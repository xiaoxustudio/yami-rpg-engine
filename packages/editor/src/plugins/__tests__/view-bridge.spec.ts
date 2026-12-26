import { describe, expect, it } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';
import {
	attachViewBridge,
	parsePluginViewTabValue,
	pluginViewTabValue,
	pluginViews
} from '@app/plugins/view-bridge';

const manifest: PluginManifest = {
	manifestVersion: 2,
	kind: 'editor',
	id: 'test.views',
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	contributes: {
		views: [
			{ id: 'test.views.panel', title: 'Test Panel', location: 'panel' },
			{ id: 'test.views.other', title: 'Other Panel', location: 'rightSidebar' }
		]
	}
};

describe('view bridge', () => {
	it('keeps known views for disabled plugins and drops them after uninstall', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest,
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.views.register({
							id: 'test.views.panel',
							component: () => Promise.resolve({ default: { render: () => null } })
						});
					}
				})
			})
		});
		attachViewBridge(host);
		expect(pluginViews.value.map((view) => view.id)).toEqual([
			'test.views.panel',
			'test.views.other'
		]);
		expect(pluginViews.value[0]).toMatchObject({
			pluginId: 'test.views',
			title: 'Test Panel',
			location: 'panel'
		});

		await host.activate('test.views');
		await host.setEnabled('test.views', false);
		expect(pluginViews.value.map((view) => view.id)).toEqual([
			'test.views.panel',
			'test.views.other'
		]);

		await host.uninstall('test.views');
		expect(pluginViews.value.map((view) => view.id)).toEqual([
			'test.views.panel',
			'test.views.other'
		]);
	});

	it('encodes and parses layout tab values', () => {
		expect(pluginViewTabValue('demo.hello.panel')).toBe('pluginView:demo.hello.panel');
		expect(parsePluginViewTabValue('pluginView:demo.hello.panel')).toBe('demo.hello.panel');
		expect(parsePluginViewTabValue('inspector')).toBeNull();
	});
});
