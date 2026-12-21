import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer, type ViteDevServer } from 'vite';
import { yamiDevPlugins } from '../../vite/plugins/yami-dev-plugins.mts';

const editorRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const demoDir = path.resolve(editorRoot, '../../examples/demo-plugin');
const demoEntry = path.join(demoDir, 'src', 'index.ts');

function toFsUrl(file: string): string {
	return '/@fs/' + file.replace(/\\/g, '/');
}

describe('yami-dev-plugins vite plugin', () => {
	let server: ViteDevServer;
	let previousDirs: string | undefined;

	beforeAll(async () => {
		previousDirs = process.env.YAMI_PLUGIN_DIRS;
		process.env.YAMI_PLUGIN_DIRS = demoDir;
		server = await createServer({
			root: editorRoot,
			configFile: false,
			logLevel: 'silent',
			plugins: [vue(), yamiDevPlugins()],
			resolve: {
				alias: {
					'@yami/plugin-sdk/vue': path.join(editorRoot, '../plugin-sdk/src/vue.ts'),
					'@yami/plugin-sdk': path.join(editorRoot, '../plugin-sdk/src/index.ts')
				}
			},
			server: {
				middlewareMode: true,
				hmr: false,
				fs: { strict: false }
			},
			appType: 'custom'
		});
	});

	afterAll(async () => {
		await server?.close();
		if (previousDirs === undefined) delete process.env.YAMI_PLUGIN_DIRS;
		else process.env.YAMI_PLUGIN_DIRS = previousDirs;
	});

	it('discovers plugin projects and exposes them through the virtual module', async () => {
		const result = await server.transformRequest('virtual:yami-dev-plugins');
		expect(result?.code).toContain('"demo.hello"');
		expect(result?.code).toContain(JSON.stringify(toFsUrl(demoEntry)).slice(1, -1));
		expect(result?.code).toContain('"entryUrl"');
	});

	it('injects a self-accepting HMR boundary into the plugin entry', async () => {
		const result = await server.transformRequest(toFsUrl(demoEntry));
		expect(result?.code).toContain('import.meta.hot.accept');
		expect(result?.code).toContain('yami:plugin-hot');
		expect(result?.code).toContain('"demo.hello"');
	});

	it('resolves plugin imports of the SDK and local modules', async () => {
		const result = await server.transformRequest(toFsUrl(demoEntry));
		expect(result?.code).toContain('plugin-sdk/src/index.ts');
		expect(result?.code).toContain('state.ts');
		expect(result?.code).toContain('HelloPanel.vue');
	});

	it('resolves shared vue to the same module for plugin and editor code', async () => {
		const fromPlugin = await server.pluginContainer.resolveId(
			'vue',
			path.join(demoDir, 'src', 'state.ts')
		);
		const fromEditor = await server.pluginContainer.resolveId(
			'vue',
			path.join(editorRoot, 'src', 'main.ts')
		);
		expect(fromPlugin?.id).toBeTruthy();
		expect(fromPlugin?.id).toBe(fromEditor?.id);
		const transformed = await server.transformRequest(
			toFsUrl(path.join(demoDir, 'src', 'state.ts'))
		);
		expect(transformed?.code).toContain('reactive');
	});
});
