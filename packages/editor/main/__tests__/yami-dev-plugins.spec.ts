import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { createServer, type ViteDevServer } from 'vite';
import { yamiDevPlugins } from '../../vite/plugins/yami-dev-plugins.mts';

const editorRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const demoDir = path.resolve(editorRoot, '../../examples/basic-plugin');
const demoEntry = path.join(demoDir, 'src', 'index.ts');

function toFsUrl(file: string): string {
	return '/@fs/' + file.replace(/\\/g, '/').replace(/^\/+/, '');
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
					'@open-yami/plugin-sdk/vue': path.join(editorRoot, '../plugin-sdk/src/vue.ts'),
					'@open-yami/plugin-sdk': path.join(editorRoot, '../plugin-sdk/src/index.ts')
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
		expect(result?.code).toContain('"example.basic"');
		expect(result?.code).toContain(JSON.stringify(toFsUrl(demoEntry)).slice(1, -1));
		expect(result?.code).toContain('"entryUrl"');
	});

	it('discovers plugins whose manifest lives in ymex.config.ts and reloads on config change', async () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-dev-plugin-config-'));
		const previous = process.env.YAMI_PLUGIN_DIRS;
		let configServer: ViteDevServer | null = null;
		try {
			fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
			fs.writeFileSync(
				path.join(dir, 'package.json'),
				JSON.stringify({ name: 'config-plugin', type: 'module' })
			);
			fs.writeFileSync(path.join(dir, 'src/index.ts'), 'export default {};\n');
			const writeConfig = (id: string): void => {
				fs.writeFileSync(
					path.join(dir, 'ymext.config.ts'),
					`export default { manifestVersion: 2, id: '${id}', kind: 'editor', devEntry: './src/index.ts', entries: { editor: './dist/editor.js' } };\n`
				);
			};
			writeConfig('config.hello');
			process.env.YAMI_PLUGIN_DIRS = dir;
			configServer = await createServer({
				root: editorRoot,
				configFile: false,
				logLevel: 'silent',
				plugins: [vue(), yamiDevPlugins()],
				resolve: {
					alias: {
						'@open-yami/plugin-sdk/vue': path.join(
							editorRoot,
							'../plugin-sdk/src/vue.ts'
						),
						'@open-yami/plugin-sdk': path.join(editorRoot, '../plugin-sdk/src/index.ts')
					}
				},
				server: {
					middlewareMode: true,
					hmr: false,
					fs: { strict: false }
				},
				appType: 'custom'
			});
			const result = await configServer.transformRequest('virtual:yami-dev-plugins');
			expect(result?.code).toContain('"config.hello"');
			expect(result?.code).toContain('"entryUrl"');
			const send = vi.spyOn(configServer.ws, 'send');
			writeConfig('config.updated');
			configServer.watcher.emit('change', path.join(dir, 'ymext.config.ts'));
			await vi.waitFor(
				() => {
					const call = send.mock.calls.find(
						(args) => (args[0] as { event?: string })?.event === 'yami:plugin-manifest'
					);
					expect((call?.[0] as { data?: { id?: string } } | undefined)?.data?.id).toBe(
						'config.updated'
					);
				},
				{ timeout: 10000 }
			);
			send.mockRestore();
		} finally {
			await configServer?.close();
			await fs.promises
				.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
				.catch(() => undefined);
			if (previous === undefined) delete process.env.YAMI_PLUGIN_DIRS;
			else process.env.YAMI_PLUGIN_DIRS = previous;
		}
	});

	it('injects a self-accepting HMR boundary into the plugin entry', async () => {
		const result = await server.transformRequest(toFsUrl(demoEntry));
		expect(result?.code).toContain('import.meta.hot.accept');
		expect(result?.code).toContain('yami:plugin-hot');
		expect(result?.code).toContain('"example.basic"');
	});

	it('resolves plugin imports of the SDK and local modules', async () => {
		const result = await server.transformRequest(toFsUrl(demoEntry));
		expect(result?.code).toContain('plugin-sdk/src/index.ts');
		expect(result?.code).toContain('state.ts');
		expect(result?.code).toContain('BasicPanel.vue');
	});

	it('emits a manifest update event when package.json changes', async () => {
		const send = vi.spyOn(server.ws, 'send');
		server.watcher.emit('change', path.join(demoDir, 'package.json'));
		await new Promise((resolve) => setTimeout(resolve, 50));
		const call = send.mock.calls.find((args) => {
			const payload = args[0] as { type?: string; event?: string; data?: { id?: string } };
			return payload?.type === 'custom' && payload.event === 'yami:plugin-manifest';
		});
		expect(call).toBeTruthy();
		const payload = call?.[0] as { data?: { id?: string } } | undefined;
		expect(payload?.data?.id).toBe('example.basic');
		send.mockRestore();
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
