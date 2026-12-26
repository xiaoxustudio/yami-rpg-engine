import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import electron from 'vite-plugin-electron';
import vueDevTools from 'vite-plugin-vue-devtools';
import { electronRendererResolve } from './vite/plugins/electron-renderer-resolve.mts';
import { copyStaticAssets } from './vite/plugins/copy-static-assets.mts';
import { sourcemapStub, localFileProxy } from './vite/plugins/dev-middleware.mts';
import { lazyMonacoFix } from './vite/plugins/lazy-monaco-fix.mts';
import { hmrKernelReload } from './vite/plugins/hmr-kernel-reload.mts';
import { yamiDevPlugins } from './vite/plugins/yami-dev-plugins.mts';
import { yamiSharedImportMap } from './vite/plugins/yami-shared-importmap.mts';
import { fileURLToPath } from 'url';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function fileToPath(src: string) {
	return fileURLToPath(new URL(src, import.meta.url));
}

const isServe = process.env.VITE_SERVE === 'true';
const editorPkg = JSON.parse(readFileSync(fileToPath('package.json'), 'utf8')) as {
	version?: string;
};
const editorVersion = editorPkg.version ?? '0.0.0';
const projectDir = process.env.VITE_PROJECT_DIR || 'Project';
const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
const devServerPort = Number(process.env.VITE_DEV_SERVER_PORT || 5173);
const useUiKitDist = process.env.VITE_UI_KIT === 'dist' || !isServe;
const uiKitAliases: Record<string, string> = useUiKitDist
	? {}
	: {
			'@open-yami/ui-kit/style.css': fileToPath('../ui-kit/src/styles/index.scss'),
			'@open-yami/ui-kit': fileToPath('../ui-kit/src/index.ts'),
			'@ui-kit': fileToPath('../ui-kit/src')
		};

function newestMtime(dir: string): number {
	let newest = 0;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		newest = Math.max(newest, entry.isDirectory() ? newestMtime(full) : statSync(full).mtimeMs);
	}
	return newest;
}

function assertUiKitDistFresh() {
	const distFiles = [
		fileToPath('../ui-kit/dist/ui-kit.js'),
		fileToPath('../ui-kit/dist/ui-kit.css')
	];
	const missing = distFiles.filter((file) => !existsSync(file));
	const newestSource = newestMtime(fileToPath('../ui-kit/src'));
	const stale = distFiles.filter(
		(file) => existsSync(file) && statSync(file).mtimeMs < newestSource
	);
	if (missing.length === 0 && stale.length === 0) return;
	throw new Error(
		`ui-kit 构建产物缺失或早于源码：${[...missing, ...stale].join(', ')}\n` +
			'编辑器以 dist 方式引用 @open-yami/ui-kit，请先运行 pnpm -F @open-yami/ui-kit build'
	);
}

if (useUiKitDist) assertUiKitDistFresh();

/**
 * 启动 Electron 前剔除 ELECTRON_RUN_AS_NODE。
 *
 * 某些终端 / 工具链（例如 DSH 的 node、pnpm shim）会把这个变量导出给整棵子进程树，
 * 于是 electron.exe 会退化成纯 Node 进程：require('electron') 返回的是可执行文件路径字符串，
 * 主进程随即在 require('electron').ipcMain 处抛
 * `TypeError: Cannot read properties of undefined (reading 'handle')`。
 * 这里显式还原成真正的 Electron 启动，避免开发环境依赖外部 shell 的状态。
 */
function devElectronEnv() {
	const env = { ...process.env };
	delete env.ELECTRON_RUN_AS_NODE;
	return env;
}

export default defineConfig({
	root: '.',
	base: './',
	define: {
		__VUE_PROD_DEVTOOLS__: true,
		__YAMI_EDITOR_VERSION__: JSON.stringify(editorVersion)
	},

	plugins: [
		vue(),
		...(isServe ? [vueDevTools()] : []),
		electronRendererResolve(),
		copyStaticAssets(fileToPath('.')),
		sourcemapStub(),
		localFileProxy(),
		lazyMonacoFix(),
		hmrKernelReload({
			enabled: isServe && process.env.VITE_UI_KIT !== 'dist',
			watchDirs: [
				fileToPath('../ui-kit/src'),
				fileToPath('../plugin-host/src'),
				fileToPath('../plugin-sdk/src')
			]
		}),
		yamiDevPlugins(),
		yamiSharedImportMap(),
		electron({
			vite: {
				build: {
					outDir: fileToPath('dist-electron'),
					emptyOutDir: true,
					sourcemap: true,
					minify: true,
					lib: {
						entry: {
							main: fileToPath('main/main.ts'),
							apk: fileToPath('main/apk.ts'),
							preload: fileToPath('main/preload.ts'),
							'preload-player': fileToPath('main/preload-player.ts')
						},
						formats: ['cjs']
					},
					rolldownOptions: {
						external: [
							'electron',
							'fs',
							'path',
							'os',
							'url',
							'util',
							'child_process',
							'http',
							'https',
							'node:fs',
							'node:path',
							'node:os',
							'node:url',
							'node:util',
							'node:child_process',
							'node:http',
							'node:https',
							'koa',
							'mime-types',
							'qrcode',
							'exceljs',
							'xml2js',
							'sharp',
							// tsc.ts 在运行期 require 它做进程内转译；必须 external，
							// 否则会把 8MB+ 的编译器打进主进程包
							'typescript',
							'uglify-js',
							'yauzl',
							'node:crypto',
							'node:fs/promises'
						]
					}
				}
			},
			onstart: async ({ startup }) => {
				const deadline = Date.now() + 15000;
				while (Date.now() < deadline) {
					try {
						// oxlint-disable-next-line no-await-in-loop
						await fetch(devServerUrl);
						break;
					} catch {
						// oxlint-disable-next-line no-await-in-loop
						await new Promise((r) => setTimeout(r, 200));
					}
				}
				// 插件默认以 server.config.root 为 cwd，electron 需要在项目根找 package.json 入口
				// env 里剔除 ELECTRON_RUN_AS_NODE，否则 electron 会以纯 Node 模式启动主进程
				await startup(
					['.', `--dirname=${projectDir}`, `--dev-server-url=${devServerUrl}`],
					{ cwd: __dirname, env: devElectronEnv() }
				);
			}
		})
	],

	build: {
		outDir: fileToPath('dist'),
		emptyOutDir: true,
		rolldownOptions: {
			preserveEntrySignatures: 'exports-only',
			input: {
				main: fileToPath('index.html'),
				'shared/vue': fileToPath('src/plugins/shared/vue.ts'),
				'shared/pinia': fileToPath('src/plugins/shared/pinia.ts'),
				'shared/vue-i18n': fileToPath('src/plugins/shared/vue-i18n.ts'),
				'shared/plugin-sdk': fileToPath('src/plugins/shared/plugin-sdk.ts'),
				'shared/plugin-sdk-vue': fileToPath('src/plugins/shared/plugin-sdk-vue.ts'),
				'shared/plugin-host': fileToPath('src/plugins/shared/plugin-host.ts'),
				'shared/ui-kit': fileToPath('src/plugins/shared/ui-kit.ts'),
				'sandbox-runtime': fileToPath('src/plugins/sandbox/runtime.ts')
			},
			external: [
				'electron',
				'node:fs',
				'node:path',
				'node:url',
				'node:os',
				'node:child_process',
				'fs-extra',
				'yauzl',
				'uglify-js'
			],
			output: {
				entryFileNames: 'assets/[name].js',
				chunkFileNames: 'assets/[name]-[hash].js',
				assetFileNames: 'assets/[name]-[hash][extname]',
				manualChunks(id: string) {
					if (id.includes('node_modules')) {
						if (id.includes('jsonc-parser') || id.includes('vscode-uri'))
							return 'ym-vue';
						if (id.includes('monaco-editor') && id.includes('nls')) return 'ym-vue';
						if (id.includes('monaco-editor')) return undefined;
						if (id.includes('vue') || id.includes('@vue')) return 'ym-vue';
						if (id.includes('pinia')) return 'ym-vue';
						if (id.includes('@vueuse')) return 'ym-vue';
						return 'vendor';
					}
					return undefined;
				}
			}
		},
		minify: true,
		sourcemap: false,
		chunkSizeWarningLimit: 7500
	},

	server: {
		host: 'localhost',
		port: devServerPort,
		strictPort: true,
		cors: true,
		warmup: {
			clientFiles: [
				'index.html',
				'src/main.ts',
				'src/App.vue',
				'src/AppShell.vue',
				'src/components/layout/LayoutPanel.vue',
				'src/engine/layout/layout.ts',
				'src/tools/window-cluster.ts'
			]
		},
		proxy: {
			// dev 模式走 Vite 代理避 CORS（prod 模式 file:// 协议无 CORS 限制）
			'^/github-raw/': {
				target: 'https://raw.githubusercontent.com',
				changeOrigin: true,
				rewrite: (p) => p.replace(/^\/github-raw\//, '/')
			},
			'^/jsdelivr/': {
				target: 'https://cdn.jsdelivr.net',
				changeOrigin: true,
				rewrite: (p) => p.replace(/^\/jsdelivr\//, '/')
			}
		}
	},

	css: {
		preprocessorOptions: {
			scss: {
				loadPaths: [fileToPath('../ui-kit/src/styles')]
			}
		}
	},

	resolve: {
		alias: {
			'@app': fileToPath('src'),
			'@open-yami/plugin-sdk/vue': fileToPath('../plugin-sdk/src/vue.ts'),
			'@open-yami/plugin-sdk': fileToPath('../plugin-sdk/src/index.ts'),
			'@open-yami/plugin-host': fileToPath('../plugin-host/src/index.ts'),
			...uiKitAliases
		},
		dedupe: ['vue', 'pinia', 'vue-i18n']
	},

	publicDir: false,

	optimizeDeps: {
		include: ['vue', 'pinia'],
		exclude: ['electron']
	}
});
