import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createStoredZip } from '../../../plugin-cli/src/package.ts';
import { packPlugin, buildRegistryIndex } from '../../../plugin-cli/src/package.ts';
import {
	discoverInstalledPluginSources,
	installPluginPackage,
	listInstalledPlugins,
	parseTrustedKeys,
	uninstallPlugin
} from '../services/plugin-installer.ts';

function sha256(value: Buffer | string): string {
	return crypto.createHash('sha256').update(value).digest('hex');
}

interface PackageOptions {
	manifest?: Record<string, unknown>;
	editorCode?: string;
	integrityFiles?: Record<string, string>;
	signature?: { keyId: string; privateKey: crypto.KeyObject } | null;
	extraEntries?: Array<{ path: string; data: Buffer }>;
}

function createPackage(options: PackageOptions = {}): Buffer {
	const manifest = {
		manifestVersion: 2,
		kind: 'editor',
		id: 'test.install',
		version: '1.0.0',
		engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
		entries: { editor: './editor.js' },
		...options.manifest
	};
	const editorCode = options.editorCode ?? 'export default { activate() {} };\n';
	const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2));
	const editorBytes = Buffer.from(editorCode);
	const files = {
		'manifest.json': sha256(manifestBytes),
		'editor.js': sha256(editorBytes),
		...options.integrityFiles
	};
	const integrityBytes = Buffer.from(
		JSON.stringify({ schemaVersion: 1, algorithm: 'sha256', files })
	);
	const entries = [
		{ path: 'manifest.json', data: manifestBytes },
		{ path: 'editor.js', data: editorBytes },
		{ path: 'integrity.json', data: integrityBytes },
		...(options.extraEntries ?? [])
	];
	if (options.signature) {
		const signature = crypto.sign(null, integrityBytes, options.signature.privateKey);
		entries.push({
			path: 'signature.json',
			data: Buffer.from(
				JSON.stringify({
					algorithm: 'ed25519',
					keyId: options.signature.keyId,
					integrity: `sha256:${sha256(integrityBytes)}`,
					signature: signature.toString('base64')
				})
			)
		});
	}
	return createStoredZip(entries);
}

function keyPair(): { privateKey: crypto.KeyObject; publicKey: string; keyId: string } {
	const pair = crypto.generateKeyPairSync('ed25519');
	const privateKey = pair.privateKey;
	const publicDer = pair.publicKey.export({ type: 'spki', format: 'der' });
	return {
		privateKey,
		publicKey: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
		keyId: sha256(Buffer.from(publicDer)).slice(0, 16)
	};
}

describe('plugin package installer', () => {
	let root = '';
	let pluginsDir = '';
	const writePackage = (buffer: Buffer, name = 'plugin.ymext'): string => {
		const file = path.join(root, name);
		fs.writeFileSync(file, buffer);
		return file;
	};

	beforeEach(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-installer-'));
		pluginsDir = path.join(root, 'plugins');
	});

	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
	});

	it('installs, lists and uninstalls a package', async () => {
		const file = writePackage(createPackage());
		const result = await installPluginPackage(file, {
			pluginsDir,
			editorVersion: '1.0.0'
		});
		expect(result).toMatchObject({
			ok: true,
			pluginId: 'test.install',
			version: '1.0.0',
			updated: false
		});
		expect(fs.existsSync(path.join(pluginsDir, 'test.install', '1.0.0', 'editor.js'))).toBe(
			true
		);
		expect(await listInstalledPlugins({ pluginsDir })).toEqual([
			{
				id: 'test.install',
				version: '1.0.0',
				displayName: 'test.install',
				dir: path.join(pluginsDir, 'test.install', '1.0.0')
			}
		]);
		const removed = await uninstallPlugin('test.install', { pluginsDir });
		expect(removed).toEqual({ ok: true, removed: true });
		expect(await listInstalledPlugins({ pluginsDir })).toEqual([]);
	});

	it('rejects tampered files and keeps existing versions intact', async () => {
		const first = writePackage(createPackage(), 'first.ymext');
		expect((await installPluginPackage(first, { pluginsDir, editorVersion: '1.0.0' })).ok).toBe(
			true
		);
		const second = writePackage(
			createPackage({ integrityFiles: { 'editor.js': '0'.repeat(64) } }),
			'second.ymext'
		);
		const failed = await installPluginPackage(second, { pluginsDir, editorVersion: '1.0.0' });
		expect(failed).toMatchObject({ ok: false, code: 'INSTALL_FAILED' });
		expect(failed.error).toMatch(/校验失败|完整性/);
		expect(
			fs.readFileSync(path.join(pluginsDir, 'test.install', '1.0.0', 'editor.js'), 'utf8')
		).toContain('export default');
		expect(fs.readdirSync(pluginsDir).filter((name) => name.startsWith('.staging'))).toEqual(
			[]
		);
	});

	it('updates to a new version and removes old version directories', async () => {
		const first = writePackage(createPackage(), 'first.ymext');
		await installPluginPackage(first, { pluginsDir, editorVersion: '1.0.0' });
		const second = writePackage(
			createPackage({ manifest: { version: '1.2.0' }, editorCode: '// v2\n' }),
			'second.ymext'
		);
		const result = await installPluginPackage(second, { pluginsDir, editorVersion: '1.0.0' });
		expect(result).toMatchObject({ ok: true, version: '1.2.0', updated: true });
		expect(fs.readdirSync(path.join(pluginsDir, 'test.install'))).toEqual(['1.2.0']);
	});

	it('rejects incompatible engines, zip traversal and missing manifests', async () => {
		const file = writePackage(createPackage());
		const incompatible = await installPluginPackage(file, {
			pluginsDir,
			editorVersion: '2.0.0'
		});
		expect(incompatible.ok).toBe(false);
		expect(incompatible.error).toContain('不兼容');
		const traversal = writePackage(
			createStoredZip([
				{ path: 'manifest.json', data: Buffer.from('{}') },
				{ path: '../escape.txt', data: Buffer.from('bad') }
			]),
			'traversal.ymext'
		);
		const rejected = await installPluginPackage(traversal, {
			pluginsDir,
			editorVersion: '1.0.0'
		});
		expect(rejected.ok).toBe(false);
		expect(rejected.error).toMatch(/非法路径|invalid relative path/);
		expect(fs.existsSync(path.join(root, 'escape.txt'))).toBe(false);
		const missing = writePackage(
			createStoredZip([{ path: 'editor.js', data: Buffer.from('x') }]),
			'missing.ymext'
		);
		const missingResult = await installPluginPackage(missing, {
			pluginsDir,
			editorVersion: '1.0.0'
		});
		expect(missingResult.ok).toBe(false);
	});

	it('verifies trusted signatures and honors requireSignature', async () => {
		const keys = keyPair();
		const signed = writePackage(
			createPackage({
				signature: { keyId: keys.keyId, privateKey: keys.privateKey }
			}),
			'signed.ymext'
		);
		const options = {
			pluginsDir,
			editorVersion: '1.0.0',
			trustedKeys: [{ keyId: keys.keyId, publicKey: keys.publicKey }]
		};
		expect((await installPluginPackage(signed, options)).ok).toBe(true);
		expect(
			(
				await installPluginPackage(signed, {
					pluginsDir,
					editorVersion: '1.0.0',
					trustedKeys: []
				})
			).ok
		).toBe(false);
		const unsigned = writePackage(createPackage(), 'unsigned.ymext');
		expect(
			(
				await installPluginPackage(unsigned, {
					pluginsDir,
					editorVersion: '1.0.0',
					requireSignature: true,
					trustedKeys: [{ keyId: keys.keyId, publicKey: keys.publicKey }]
				})
			).ok
		).toBe(false);
		const parsed = parseTrustedKeys(
			JSON.stringify({ keys: [{ keyId: keys.keyId, publicKey: keys.publicKey }] })
		);
		expect(parsed).toHaveLength(1);
		expect(parsed[0]?.keyId).toBe(keys.keyId);
	});

	it('rejects plugins that reference Node escape hatches', async () => {
		const file = writePackage(
			createPackage({ editorCode: 'window.__nodeRequire("fs");\n' }),
			'unsafe.ymext'
		);
		const result = await installPluginPackage(file, { pluginsDir, editorVersion: '1.0.0' });
		expect(result.ok).toBe(false);
		expect(result.error).toContain('禁止的宿主访问');
	});

	it('rejects bare Node module imports that resolve through the editor import map', async () => {
		const file = writePackage(
			createPackage({ editorCode: "const fs = (await import('fs')).default;\n" }),
			'bare-import.ymext'
		);
		const result = await installPluginPackage(file, { pluginsDir, editorVersion: '1.0.0' });
		expect(result.ok).toBe(false);
		expect(result.error).toContain('禁止的宿主访问');
	});

	it('rejects window.require aliases', async () => {
		const file = writePackage(
			createPackage({ editorCode: "const r = window['require']; r('fs');\n" }),
			'alias.ymext'
		);
		const result = await installPluginPackage(file, { pluginsDir, editorVersion: '1.0.0' });
		expect(result.ok).toBe(false);
		expect(result.error).toContain('禁止的宿主访问');
	});

	it('rejects invalid plugin ids on uninstall', async () => {
		expect(await uninstallPlugin('../bad', { pluginsDir })).toMatchObject({
			ok: false,
			code: 'INVALID_PLUGIN_ID'
		});
	});

	it('skips installed plugins whose files were modified after install', async () => {
		const file = writePackage(createPackage());
		expect((await installPluginPackage(file, { pluginsDir, editorVersion: '1.0.0' })).ok).toBe(
			true
		);
		expect(
			await discoverInstalledPluginSources({ pluginsDir, editorVersion: '1.0.0' })
		).toHaveLength(1);
		const target = path.join(pluginsDir, 'test.install', '1.0.0', 'editor.js');
		fs.writeFileSync(target, 'export default { activate() {} }; // tampered\n');
		expect(
			await discoverInstalledPluginSources({ pluginsDir, editorVersion: '1.0.0' })
		).toEqual([]);
	});
});

describe('plugin package CLI helpers', () => {
	let root = '';
	beforeEach(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-pack-'));
	});
	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
	});

	it('packs a signed plugin, builds a registry index and installs the package', async () => {
		const pluginDir = path.join(root, 'demo');
		const dist = path.join(pluginDir, 'dist');
		fs.mkdirSync(dist, { recursive: true });
		fs.writeFileSync(
			path.join(dist, 'manifest.json'),
			JSON.stringify({
				manifestVersion: 2,
				kind: 'editor',
				id: 'demo.pack',
				version: '1.0.0',
				displayName: 'Demo Pack',
				engines: { editor: '^1.0.0' },
				entries: { editor: './editor.js' }
			})
		);
		fs.writeFileSync(path.join(dist, 'editor.js'), 'export default {};\n');
		const keys = keyPair();
		const keyFile = path.join(root, 'private.pem');
		fs.writeFileSync(
			keyFile,
			keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
		);
		const packed = packPlugin({ dir: pluginDir, keyFile });
		expect(path.extname(packed.outputPath)).toBe('.ymext');
		expect(packed.metadata.id).toBe('demo.pack');
		expect(packed.metadata.signature?.keyId).toBe(keys.keyId);
		const index = buildRegistryIndex({ dir: path.dirname(packed.outputPath) });
		expect(index.index.plugins).toHaveLength(1);
		expect(index.index.plugins[0]).toMatchObject({
			id: 'demo.pack',
			version: '1.0.0',
			signature: { keyId: keys.keyId }
		});
		const result = await installPluginPackage(packed.outputPath, {
			pluginsDir: path.join(root, 'installed'),
			editorVersion: '1.0.0',
			trustedKeys: [{ keyId: keys.keyId, publicKey: keys.publicKey }]
		});
		expect(result.ok).toBe(true);
	});
});
