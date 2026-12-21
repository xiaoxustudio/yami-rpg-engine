import { afterEach, describe, expect, it } from 'vitest';
import nodeFs from 'node:fs';
import nodeOs from 'node:os';
import nodePath from 'node:path';
import { discoverInstalledPlugins } from '@app/plugins/installed-plugin-sources';

const tempRoots: string[] = [];

function makeRoot(): string {
	const root = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), 'yami-installed-plugins-'));
	tempRoots.push(root);
	return root;
}

function writeManifest(
	root: string,
	pluginDir: string,
	version: string,
	manifest: Record<string, unknown>
): void {
	const dir = nodePath.join(root, pluginDir, version);
	nodeFs.mkdirSync(dir, { recursive: true });
	nodeFs.writeFileSync(nodePath.join(dir, 'manifest.json'), JSON.stringify(manifest));
}

function baseManifest(id: string, entries: Record<string, string>): Record<string, unknown> {
	return { manifestVersion: 1, id, version: '1.0.0', entries };
}

afterEach(() => {
	while (tempRoots.length > 0) {
		nodeFs.rmSync(tempRoots.pop()!, { recursive: true, force: true });
	}
});

describe('installed plugin discovery', () => {
	it('picks the highest version directory and builds yami-plugin urls', () => {
		const root = makeRoot();
		writeManifest(
			root,
			'demo.hello',
			'1.0.2',
			baseManifest('demo.hello', { editor: './editor.js' })
		);
		writeManifest(
			root,
			'demo.hello',
			'1.0.10',
			baseManifest('demo.hello', { editor: './editor.js', style: './editor.css' })
		);
		writeManifest(
			root,
			'demo.hello',
			'1.0.9',
			baseManifest('demo.hello', { editor: './editor.js' })
		);
		nodeFs.mkdirSync(nodePath.join(root, 'demo.hello', '2.0.0'), { recursive: true });

		const plugins = discoverInstalledPlugins({ rootDir: root, requireElectronBridge: false });
		expect(plugins).toHaveLength(1);
		expect(plugins[0]).toMatchObject({
			id: 'demo.hello',
			version: '1.0.10',
			entryUrl: 'yami-plugin://demo.hello/1.0.10/editor.js',
			styleUrl: 'yami-plugin://demo.hello/1.0.10/editor.css'
		});
	});

	it('falls back to 1.0.9 when the newest version directory has no valid manifest', () => {
		const root = makeRoot();
		writeManifest(
			root,
			'demo.hello',
			'1.0.9',
			baseManifest('demo.hello', { editor: './editor.js' })
		);
		nodeFs.mkdirSync(nodePath.join(root, 'demo.hello', '1.0.10'), { recursive: true });
		nodeFs.writeFileSync(
			nodePath.join(root, 'demo.hello', '1.0.10', 'manifest.json'),
			'{ broken'
		);

		const plugins = discoverInstalledPlugins({ rootDir: root, requireElectronBridge: false });
		expect(plugins.map((plugin) => plugin.version)).toEqual(['1.0.9']);
	});

	it('encodes nested entry paths and ignores non-directory or invalid entries', () => {
		const root = makeRoot();
		writeManifest(
			root,
			'first.plugin',
			'2.1.0',
			baseManifest('first.plugin', { editor: './dist/editor.js' })
		);
		writeManifest(root, 'second.plugin', '1.0.0', {
			manifestVersion: 2,
			id: 'second.plugin',
			entries: { editor: './editor.js' }
		});
		nodeFs.writeFileSync(nodePath.join(root, 'README.txt'), 'not a plugin dir');
		nodeFs.mkdirSync(nodePath.join(root, 'empty.plugin'), { recursive: true });

		const plugins = discoverInstalledPlugins({ rootDir: root, requireElectronBridge: false });
		expect(plugins).toHaveLength(1);
		expect(plugins[0]?.entryUrl).toBe('yami-plugin://first.plugin/2.1.0/dist/editor.js');
	});

	it('returns nothing when the plugins directory does not exist or the Electron bridge is unavailable', () => {
		const root = makeRoot();
		expect(
			discoverInstalledPlugins({
				rootDir: nodePath.join(root, 'missing'),
				requireElectronBridge: false
			})
		).toEqual([]);
		writeManifest(
			root,
			'demo.hello',
			'1.0.0',
			baseManifest('demo.hello', { editor: './editor.js' })
		);
		expect(discoverInstalledPlugins({ rootDir: root })).toEqual([]);
	});
});
