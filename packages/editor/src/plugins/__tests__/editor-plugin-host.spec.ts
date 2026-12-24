import { describe, expect, it, vi } from 'vitest';
import { definePlugin, type PluginManifest } from '@yami/plugin-sdk';
import {
	ensureEditorPluginHost,
	notifyProjectClosed,
	notifyProjectOpened,
	notifyProjectSaved
} from '@app/plugins/editor-plugin-host';
import {
	getPluginMenuEntries,
	pluginMenuEntryToMenuItem,
	runPluginCommand,
	startPluginMenuBridge
} from '@app/plugins/menu-bridge';
import { getEditorStore } from '@app/stores/editor';

const PROBE_MANIFEST: PluginManifest = {
	manifestVersion: 2,
	kind: 'editor',
	id: 'acme.event.probe',
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	contributes: { commands: [{ id: 'acme.event.probe', title: 'Probe' }] }
};

describe('editor plugin host integration', () => {
	it('registers the builtin plugin lazily and executes its command with the project read capability', async () => {
		const store = getEditorStore();
		store.setConfig({ project: 'F:/demo/MyGame.yamirpg' });
		store.setState('open');

		const host = await ensureEditorPluginHost();
		const plugin = host.get('yami.builtin.welcome');
		expect(plugin?.builtin).toBe(true);
		expect(plugin?.state).toBe('inactive');
		expect(host.registry.get('views', 'yami.builtin.welcome')?.declarative).toBe(true);

		const result = await host.executeCommand('yami.builtin.about');
		expect(result).toEqual({
			pluginApi: '2.0.0',
			showVersion: true,
			project: { open: true, name: 'MyGame.yamirpg', path: 'F:/demo/MyGame.yamirpg' }
		});
		expect(host.get('yami.builtin.welcome')?.state).toBe('active');

		const view = host.registry.get('views', 'yami.builtin.welcome');
		expect(view?.declarative).toBe(false);
		expect(view?.contribution.title).toBe('开始使用');
		expect(typeof view?.contribution.component).toBe('function');
		const loader = view!.contribution.component as () => Promise<{ default?: unknown }>;
		const module = await loader();
		expect(module.default).toBeTruthy();
	});

	it('exposes declarative menu contributions and runs commands through the menu bridge', async () => {
		const host = await ensureEditorPluginHost();
		startPluginMenuBridge();
		await vi.waitFor(() => {
			expect(
				getPluginMenuEntries('window').some(
					(entry) => entry.commandId === 'yami.builtin.about'
				)
			).toBe(true);
		});
		const entry = getPluginMenuEntries('window').find(
			(candidate) => candidate.commandId === 'yami.builtin.about'
		);
		expect(entry?.title).toBe('Extension Host Info');

		const result = await runPluginCommand('yami.builtin.about');
		expect(result).toMatchObject({ pluginApi: '2.0.0' });
		expect(host.get('yami.builtin.welcome')?.state).toBe('active');
	});

	it('maps submenu and separator menu contributions', async () => {
		const host = await ensureEditorPluginHost();
		startPluginMenuBridge();
		await host.addSource({
			manifest: {
				manifestVersion: 2,
				kind: 'editor',
				id: 'acme.menu.probe',
				version: '1.0.0',
				engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
				contributes: {
					commands: [{ id: 'acme.menu.probe', title: 'Probe Command' }],
					menus: [
						{
							id: 'acme.menu.root',
							slot: 'help',
							title: 'Acme Tools',
							submenu: [
								{ title: 'Run Probe', command: 'acme.menu.probe' },
								{ separator: true },
								{ command: 'acme.menu.probe' }
							]
						}
					]
				}
			},
			load: () => ({ default: definePlugin({}) })
		});
		await vi.waitFor(() => {
			expect(
				getPluginMenuEntries('help').some((entry) => entry.id === 'acme.menu.root')
			).toBe(true);
		});
		const entry = getPluginMenuEntries('help').find((item) => item.id === 'acme.menu.root')!;
		expect(entry.children).toHaveLength(3);
		expect(entry.children?.[0]).toMatchObject({
			title: 'Run Probe',
			commandId: 'acme.menu.probe'
		});
		expect(entry.children?.[1]?.separator).toBe(true);
		expect(entry.children?.[2]?.title).toBe('Probe Command');

		const menuItem = pluginMenuEntryToMenuItem(entry);
		expect(menuItem.label).toBe('Acme Tools');
		expect(menuItem.submenu).toHaveLength(3);
		expect(menuItem.submenu?.[1]).toEqual({ type: 'separator' });
	});

	it('forwards project lifecycle events to active plugins', async () => {
		const host = await ensureEditorPluginHost();
		const events: unknown[] = [];
		await host.addSource({
			manifest: PROBE_MANIFEST,
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.on('project:opened', (payload) => events.push(['opened', payload]));
						ctx.on('project:saved', (payload) => events.push(['saved', payload]));
						ctx.on('project:closed', () => events.push(['closed']));
					}
				})
			})
		});
		await host.activate('acme.event.probe');

		const store = getEditorStore();
		store.setConfig({ project: 'F:/demo/AnotherGame.yamirpg' });
		store.setState('open');
		await notifyProjectOpened();
		await notifyProjectSaved();
		store.setConfig({ project: '' });
		store.setState('closed');
		await notifyProjectClosed();

		expect(events).toEqual([
			['opened', { name: 'AnotherGame.yamirpg', path: 'F:/demo/AnotherGame.yamirpg' }],
			['saved', { name: 'AnotherGame.yamirpg', path: 'F:/demo/AnotherGame.yamirpg' }],
			['closed']
		]);
	});

	it('routes hot reloads dispatched by the dev plugin boundary', async () => {
		const host = await ensureEditorPluginHost();
		await host.executeCommand('yami.builtin.about');
		window.dispatchEvent(
			new CustomEvent('yami:plugin-hot', {
				detail: {
					pluginId: 'yami.builtin.welcome',
					module: {
						default: definePlugin({
							activate(ctx) {
								ctx.commands.register({
									id: 'yami.builtin.about',
									run: () => 'hot'
								});
							}
						})
					}
				}
			})
		);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(await host.executeCommand('yami.builtin.about')).toBe('hot');
		expect(host.get('yami.builtin.welcome')?.state).toBe('active');
	});
});
