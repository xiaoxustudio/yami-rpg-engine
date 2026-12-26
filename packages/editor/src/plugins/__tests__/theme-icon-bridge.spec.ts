import { afterEach, describe, expect, it } from 'vitest';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';
import { attachIconBridge, resolvePluginIcon } from '@app/plugins/icon-bridge';
import {
	applyPluginTheme,
	attachThemeBridge,
	getActivePluginThemeId,
	getPluginThemeEntries
} from '@app/plugins/theme-bridge';

const manifest = (id: string): PluginManifest => ({
	manifestVersion: 2,
	kind: 'editor',
	id,
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	contributes: {
		themes: [
			{
				id: `${id}.theme`,
				title: 'Test Theme',
				kind: 'dark',
				tokens: { '--ym-color-primary': '#123456' }
			}
		],
		icons: [{ id: `${id}.icon`, title: 'Test Icon', glyph: '★' }]
	}
});

afterEach(() => {
	document.documentElement.classList.remove('dark');
	document.documentElement.style.removeProperty('--ym-color-primary');
	try {
		window.localStorage.removeItem('yami.plugins.v1.theme');
	} catch {
		// ignore
	}
});

describe('theme bridge', () => {
	it('applies plugin themes via CSS variables, tracks active id and clears on deactivate', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest: manifest('test.themes'),
			load: () => ({ default: definePlugin({}) })
		});
		attachThemeBridge(host);

		expect(getPluginThemeEntries().map((entry) => entry.id)).toEqual(['test.themes.theme']);
		expect(getActivePluginThemeId()).toBeNull();
		expect(applyPluginTheme('test.themes.theme')).toBe(true);
		expect(getActivePluginThemeId()).toBe('test.themes.theme');
		expect(document.documentElement.classList.contains('dark')).toBe(true);
		expect(document.documentElement.style.getPropertyValue('--ym-color-primary')).toBe(
			'#123456'
		);
		expect(window.localStorage.getItem('yami.plugins.v1.theme')).toBe('test.themes.theme');
		expect(applyPluginTheme('missing.theme')).toBe(false);

		window.dispatchEvent(new Event('themechange'));
		expect(getActivePluginThemeId()).toBeNull();
		expect(document.documentElement.style.getPropertyValue('--ym-color-primary')).toBe('');
		expect(window.localStorage.getItem('yami.plugins.v1.theme')).toBeNull();

		expect(applyPluginTheme('test.themes.theme')).toBe(true);
		expect(applyPluginTheme(null)).toBe(true);
		expect(getActivePluginThemeId()).toBeNull();
		expect(document.documentElement.style.getPropertyValue('--ym-color-primary')).toBe('');

		expect(applyPluginTheme('test.themes.theme')).toBe(true);
		await host.setEnabled('test.themes', false);
		expect(getPluginThemeEntries()).toEqual([]);
		expect(getActivePluginThemeId()).toBeNull();
		expect(document.documentElement.style.getPropertyValue('--ym-color-primary')).toBe('');
	});
});

describe('icon bridge', () => {
	it('resolves declarative icons and drops them when the plugin is disabled', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest: {
				...manifest('test.icons'),
				contributes: { icons: [{ id: 'test.icons.icon', title: 'Test Icon', glyph: '★' }] }
			},
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.register('icons', {
							id: 'test.icons.runtime',
							title: 'Runtime Icon',
							svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"></svg>'
						});
					}
				})
			})
		});
		attachIconBridge(host);
		expect(resolvePluginIcon('test.icons.icon')?.glyph).toBe('★');
		expect(resolvePluginIcon('test.icons.runtime')).toBeNull();
		expect(resolvePluginIcon('unknown')).toBeNull();

		await host.activate('test.icons');
		expect(resolvePluginIcon('test.icons.runtime')?.svg).toContain('<svg');

		await host.deactivate('test.icons');
		expect(resolvePluginIcon('test.icons.runtime')).toBeNull();

		await host.setEnabled('test.icons', false);
		expect(resolvePluginIcon('test.icons.icon')).toBeNull();
	});
});
