import { describe, expect, it, vi } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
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
	it('registers added plugins lazily and executes their commands with project context', async () => {
		const store = getEditorStore();
		store.setConfig({ project: 'F:/demo/MyGame.yamirpg' });
		store.setState('open');
		const host = await ensureEditorPluginHost();
		await host.addSource({
			manifest: {
				manifestVersion: 2,
				kind: 'editor',
				id: 'acme.host.probe',
				version: '1.0.0',
				permissions: ['project:read'],
				engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
				contributes: { commands: [{ id: 'acme.host.probe.about', title: 'About' }] }
			},
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.host.probe.about',
							run: () => ({
								pluginApi: ctx.core.info.pluginApi,
								project: ctx.core.project.summary()
							})
						});
					}
				})
			})
		});
		const plugin = host.get('acme.host.probe');
		expect(plugin?.state).toBe('inactive');
		const result = await host.executeCommand('acme.host.probe.about');
		expect(result).toEqual({
			pluginApi: '2.0.0',
			project: { open: true, name: 'MyGame.yamirpg', path: 'F:/demo/MyGame.yamirpg' }
		});
		expect(host.get('acme.host.probe')?.state).toBe('active');
	});

	it('exposes declarative menu contributions and runs commands through the menu bridge', async () => {
		const host = await ensureEditorPluginHost();
		await host.addSource({
			manifest: {
				manifestVersion: 2,
				kind: 'editor',
				id: 'acme.menu.bridge',
				version: '1.0.0',
				engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
				contributes: {
					commands: [{ id: 'acme.menu.bridge.run', title: 'Bridge Run' }],
					menus: [
						{
							id: 'acme.menu.bridge.root',
							slot: 'window',
							command: 'acme.menu.bridge.run',
							title: 'Bridge Menu'
						}
					]
				}
			},
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.menu.bridge.run',
							run: () => ({ pluginApi: ctx.core.info.pluginApi })
						});
					}
				})
			})
		});
		startPluginMenuBridge();
		await vi.waitFor(() => {
			expect(
				getPluginMenuEntries('window').some(
					(entry) => entry.commandId === 'acme.menu.bridge.run'
				)
			).toBe(true);
		});
		const entry = getPluginMenuEntries('window').find(
			(candidate) => candidate.commandId === 'acme.menu.bridge.run'
		);
		expect(entry?.title).toBe('Bridge Menu');
		const result = await runPluginCommand('acme.menu.bridge.run');
		expect(result).toMatchObject({ pluginApi: '2.0.0' });
		expect(host.get('acme.menu.bridge')?.state).toBe('active');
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
		await host.addSource({
			manifest: {
				manifestVersion: 2,
				kind: 'editor',
				id: 'acme.hot.probe',
				version: '1.0.0',
				engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
				contributes: { commands: [{ id: 'acme.hot.probe', title: 'Hot' }] }
			},
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.hot.probe',
							run: () => 'cold'
						});
					}
				})
			})
		});
		expect(await host.executeCommand('acme.hot.probe')).toBe('cold');
		window.dispatchEvent(
			new CustomEvent('yami:plugin-hot', {
				detail: {
					pluginId: 'acme.hot.probe',
					module: {
						default: definePlugin({
							activate(ctx) {
								ctx.commands.register({
									id: 'acme.hot.probe',
									run: () => 'hot'
								});
							}
						})
					}
				}
			})
		);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(await host.executeCommand('acme.hot.probe')).toBe('hot');
		expect(host.get('acme.hot.probe')?.state).toBe('active');
	});
});
