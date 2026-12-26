import { describe, expect, it } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';
import { attachStatusBarBridge, statusBarState } from '@app/plugins/status-bridge';

const manifest: PluginManifest = {
	manifestVersion: 2,
	kind: 'editor',
	id: 'test.statusbar',
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	contributes: {
		statusBar: [
			{ id: 'test.status.right', position: 'right', text: 'Right', order: 2 },
			{
				id: 'test.status.left',
				position: 'left',
				text: 'Left',
				order: 1,
				command: 'test.statusbar.run'
			}
		]
	}
};

describe('status bar bridge', () => {
	it('tracks declarative and runtime status bar contributions in order', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest,
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.statusBar.contribute({
							id: 'test.status.runtime',
							position: 'left',
							text: 'Runtime',
							order: 0
						});
					}
				})
			})
		});
		attachStatusBarBridge(host);
		expect(statusBarState.attached).toBe(true);
		expect(statusBarState.entries.map((entry) => entry.id)).toEqual([
			'test.status.left',
			'test.status.right'
		]);
		expect(statusBarState.entries[0]).toMatchObject({
			pluginId: 'test.statusbar',
			position: 'left',
			text: 'Left',
			command: 'test.statusbar.run'
		});

		await host.activate('test.statusbar');
		expect(statusBarState.entries.map((entry) => entry.id)).toEqual([
			'test.status.runtime',
			'test.status.left',
			'test.status.right'
		]);

		await host.deactivate('test.statusbar');
		expect(statusBarState.entries.map((entry) => entry.id)).toEqual([
			'test.status.left',
			'test.status.right'
		]);

		await host.setEnabled('test.statusbar', false);
		expect(statusBarState.entries).toEqual([]);
	});
});
