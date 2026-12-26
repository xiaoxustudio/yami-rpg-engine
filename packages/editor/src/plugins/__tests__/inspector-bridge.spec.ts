import { describe, expect, it, vi } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';
import {
	activeInspectorType,
	attachInspectorBridge,
	inspectorSections,
	setActiveInspectorType,
	visibleInspectorSections
} from '@app/plugins/inspector-bridge';

const manifest: PluginManifest = {
	manifestVersion: 2,
	kind: 'editor',
	id: 'test.inspector',
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	activationEvents: ['onInspector:fileActor'],
	contributes: {
		'inspector.sections': [
			{ id: 'test.section', target: 'fileActor', title: 'Test Section' },
			{ id: 'test.global', title: 'Global Section' }
		]
	}
};

describe('inspector bridge', () => {
	it('lazily activates plugins on inspector:type and renders matching sections only', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest,
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.inspector.sections.register({
							id: 'test.section',
							component: () => Promise.resolve({ default: { render: () => null } })
						});
						ctx.inspector.sections.register({
							id: 'test.global',
							component: () => Promise.resolve({ default: { render: () => null } })
						});
					}
				})
			})
		});
		attachInspectorBridge(host);
		setActiveInspectorType(null);
		expect(visibleInspectorSections()).toEqual([]);
		expect(inspectorSections.value.map((section) => section.id)).toEqual([
			'test.section',
			'test.global'
		]);

		setActiveInspectorType('fileActor');
		await vi.waitFor(() => {
			expect(host.get('test.inspector')?.state).toBe('active');
			expect(visibleInspectorSections('fileActor').length).toBeGreaterThan(0);
		});
		expect(visibleInspectorSections('fileActor').map((section) => section.id)).toEqual([
			'test.section',
			'test.global'
		]);
		expect(activeInspectorType.value).toBe('fileActor');

		setActiveInspectorType('fileScene');
		expect(visibleInspectorSections('fileScene').map((section) => section.id)).toEqual([
			'test.global'
		]);

		setActiveInspectorType(null);
		expect(visibleInspectorSections()).toEqual([]);
	});
});
