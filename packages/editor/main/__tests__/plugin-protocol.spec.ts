import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pluginProtocolResponse, rewriteSharedModuleImports } from '../services/plugin-protocol.ts';
import { appAssetProtocolResponse } from '../services/app-protocol.ts';

describe('plugin protocol', () => {
	let root = '';
	let pluginsRoot = '';

	beforeEach(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-protocol-'));
		pluginsRoot = path.join(root, 'plugins');
		const pluginDir = path.join(pluginsRoot, 'test.plugin', '1.0.0');
		fs.mkdirSync(pluginDir, { recursive: true });
		fs.writeFileSync(path.join(pluginDir, 'editor.js'), 'export default {};\n');
		fs.writeFileSync(path.join(pluginDir, 'style.css'), 'body {}\n');
		const secretDir = path.join(root, 'secret', '1.0.0');
		fs.mkdirSync(secretDir, { recursive: true });
		fs.writeFileSync(path.join(secretDir, 'leak.txt'), 'secret\n');
	});

	afterEach(() => {
		fs.rmSync(root, { recursive: true, force: true });
	});

	it('serves files inside the plugin root', async () => {
		const response = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://test.plugin/1.0.0/editor.js'
		);
		expect(response.status).toBe(200);
		expect(await response.text()).toBe('export default {};\n');
	});

	it('rejects encoded plugin id traversal', async () => {
		const response = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://..%2Fsecret/1.0.0/leak.txt'
		);
		expect(response.status).not.toBe(200);
		expect(await response.text()).not.toContain('secret');
	});

	it('rejects traversal through the version segment', async () => {
		const response = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://test.plugin/..%2F..%2Fsecret/1.0.0/leak.txt'
		);
		expect(response.status).not.toBe(200);
	});

	it('rejects encoded parent segments in the file path', async () => {
		const response = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://test.plugin/1.0.0/%2e%2e%2fsecret%2f1.0.0%2fleak.txt'
		);
		expect(response.status).not.toBe(200);
	});

	it('rejects invalid versions and missing files', async () => {
		expect(
			pluginProtocolResponse(pluginsRoot, 'yami-plugin://test.plugin/not-a-version/editor.js')
				.status
		).toBe(403);
		expect(
			pluginProtocolResponse(pluginsRoot, 'yami-plugin://test.plugin/1.0.0/missing.js').status
		).toBe(404);
	});

	it('only echoes an explicitly allowed origin', async () => {
		const allowed = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://test.plugin/1.0.0/editor.js',
			'null'
		);
		expect(allowed.headers.get('access-control-allow-origin')).toBe('null');
		const anonymous = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://test.plugin/1.0.0/editor.js'
		);
		expect(anonymous.headers.get('access-control-allow-origin')).toBeNull();
	});

	it('rewrites shared module specifiers for isolated worlds', () => {
		const rewritten = rewriteSharedModuleImports(
			"import { createApp } from '@open-yami-shared/vue';\nexport * from '@open-yami-shared/plugin-sdk';",
			(name) => `yami-app://app/assets/shared/${name}.js`
		);
		expect(rewritten).toContain('yami-app://app/assets/shared/vue.js');
		expect(rewritten).toContain('yami-app://app/assets/shared/plugin-sdk.js');
	});

	it('rewrites shared imports while serving plugin files', async () => {
		const pluginDir = path.join(pluginsRoot, 'test.plugin', '1.0.0');
		fs.writeFileSync(
			path.join(pluginDir, 'shared.js'),
			"import { createApp } from '@open-yami-shared/vue';\n"
		);
		const response = pluginProtocolResponse(
			pluginsRoot,
			'yami-plugin://test.plugin/1.0.0/shared.js',
			null,
			(name) => `yami-app://app/assets/shared/${name}.js`
		);
		expect(await response.text()).toContain('yami-app://app/assets/shared/vue.js');
	});
});

describe('app asset protocol', () => {
	it('serves files under the app asset root and rejects traversal', async () => {
		const distRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-app-protocol-'));
		try {
			fs.mkdirSync(path.join(distRoot, 'assets'), { recursive: true });
			fs.writeFileSync(
				path.join(distRoot, 'assets', 'shared.js'),
				'export const ok = true;\n'
			);
			const served = appAssetProtocolResponse(
				distRoot,
				'yami-app://app/assets/shared.js',
				'null'
			);
			expect(served.status).toBe(200);
			expect(await served.text()).toContain('export const ok = true');
			expect(served.headers.get('access-control-allow-origin')).toBe('null');
			const traversal = appAssetProtocolResponse(
				distRoot,
				'yami-app://app/..%2Fsecret%2F1.0.0%2Fleak.txt',
				'null'
			);
			expect(traversal.status).not.toBe(200);
		} finally {
			fs.rmSync(distRoot, { recursive: true, force: true });
		}
	});
});
