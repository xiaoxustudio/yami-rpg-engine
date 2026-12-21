import { describe, expect, it } from 'vitest';
import { definePlugin } from '@yami/plugin-sdk';
import { ensureEditorPluginHost } from '@app/plugins/editor-plugin-host';
import { getEditorStore } from '@app/stores/editor';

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
			pluginApi: '1.0.0',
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
