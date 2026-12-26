import { afterEach, describe, expect, it, vi } from 'vitest';
import { discoverInstalledPlugins } from '@app/plugins/installed-plugin-sources';

function bridgeWith(discovered: unknown): void {
	window.yami = {
		...(window.yami as NonNullable<typeof window.yami>),
		invoke: {
			...(window.yami?.invoke as NonNullable<typeof window.yami>['invoke']),
			pluginDiscover: vi.fn().mockResolvedValue(discovered)
		}
	} as NonNullable<typeof window.yami>;
}

const originalBridge = window.yami;

afterEach(() => {
	window.yami = originalBridge;
});

describe('installed plugin discovery via IPC gateway', () => {
	it('builds yami-plugin urls from main-process discovery results', async () => {
		bridgeWith([
			{
				id: 'demo.hello',
				version: '1.0.10',
				displayName: 'Demo',
				dir: '/plugins/demo.hello/1.0.10',
				dirName: 'demo.hello',
				entry: './dist/editor.js',
				style: './editor.css',
				manifest: {
					manifestVersion: 2,
					kind: 'editor',
					id: 'demo.hello',
					version: '1.0.10',
					entries: { editor: './dist/editor.js', style: './editor.css' }
				}
			}
		]);
		const plugins = await discoverInstalledPlugins();
		expect(plugins).toHaveLength(1);
		expect(plugins[0]).toMatchObject({
			id: 'demo.hello',
			version: '1.0.10',
			entryUrl: 'yami-plugin://demo.hello/1.0.10/dist/editor.js',
			styleUrl: 'yami-plugin://demo.hello/1.0.10/editor.css'
		});
	});

	it('encodes nested entry paths and drops invalid manifests', async () => {
		bridgeWith([
			{
				id: 'first.plugin',
				version: '2.1.0',
				dir: '/plugins/first/2.1.0',
				dirName: 'first.plugin',
				entry: './dist/editor.js',
				manifest: { manifestVersion: 2, kind: 'editor', id: 'first.plugin', entries: {} }
			},
			{
				id: 'second.plugin',
				version: '1.0.0',
				dir: '/plugins/second/1.0.0',
				dirName: 'second.plugin',
				entry: './editor.js',
				manifest: { manifestVersion: 1, id: 'second.plugin', entries: {} }
			}
		]);
		const plugins = await discoverInstalledPlugins();
		expect(plugins.map((plugin) => plugin.id)).toEqual(['first.plugin']);
		expect(plugins[0]?.entryUrl).toBe('yami-plugin://first.plugin/2.1.0/dist/editor.js');
	});

	it('returns nothing when the bridge is unavailable or discovery fails', async () => {
		window.yami = undefined;
		expect(await discoverInstalledPlugins()).toEqual([]);
		bridgeWith(undefined);
		expect(await discoverInstalledPlugins()).toEqual([]);
	});
});
