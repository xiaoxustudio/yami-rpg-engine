import fs from 'node:fs';
import path from 'node:path';

export const SHARED_MODULES = {
	vue: '@yami-shared/vue',
	pinia: '@yami-shared/pinia',
	'vue-i18n': '@yami-shared/vue-i18n',
	'@yami/plugin-sdk': '@yami-shared/plugin-sdk',
	'@yami/plugin-sdk/vue': '@yami-shared/plugin-sdk-vue',
	'@yami/plugin-host': '@yami-shared/plugin-host',
	'@yami/ui-kit': '@yami-shared/ui-kit'
};

export function readPluginManifest(root) {
	const pkgPath = path.join(root, 'package.json');
	const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
	const manifest = pkg?.yami?.plugin;
	if (!manifest || typeof manifest !== 'object') {
		throw new Error(`[yami] ${pkgPath} 缺少 yami.plugin manifest`);
	}
	return manifest;
}

export function resolveSourceEntry(root, manifest) {
	const candidates = [];
	if (typeof manifest.devEntry === 'string') candidates.push(manifest.devEntry);
	candidates.push('src/index.ts', 'src/index.tsx', 'src/index.js');
	for (const candidate of candidates) {
		const full = path.resolve(root, candidate);
		if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
	}
	throw new Error(`[yami] 插件 "${manifest.id}" 找不到源码入口（devEntry 或 src/index.ts）`);
}

export function builtManifest(manifest) {
	const next = {
		...manifest,
		entries: { ...manifest.entries, editor: './editor.js' }
	};
	delete next.devEntry;
	return next;
}

export function yamiPlugin() {
	return {
		name: 'yami-plugin-build',
		enforce: 'pre',
		config(userConfig) {
			const root = userConfig.root ? path.resolve(userConfig.root) : process.cwd();
			const manifest = readPluginManifest(root);
			const entry = resolveSourceEntry(root, manifest);
			return {
				build: {
					outDir: 'dist',
					emptyOutDir: true,
					lib: {
						entry,
						formats: ['es'],
						fileName: () => 'editor.js'
					},
					rollupOptions: {
						external: Object.keys(SHARED_MODULES),
						output: {
							paths: SHARED_MODULES,
							entryFileNames: 'editor.js',
							chunkFileNames: 'chunks/[name]-[hash].js',
							assetFileNames: (assetInfo) => {
								const name = assetInfo.names?.[0] ?? assetInfo.name ?? '';
								return name.endsWith('.css')
									? 'editor.css'
									: 'assets/[name]-[hash][extname]';
							}
						}
					}
				}
			};
		},
		writeBundle(options) {
			const root = options.dir ? path.resolve(options.dir) : path.resolve('dist');
			const manifest = readPluginManifest(path.resolve(root, '..'));
			const next = builtManifest(manifest);
			if (fs.existsSync(path.join(root, 'editor.css'))) {
				next.entries = { ...next.entries, style: './editor.css' };
			}
			fs.writeFileSync(
				path.join(root, 'manifest.json'),
				JSON.stringify(next, null, '\t') + '\n'
			);
		}
	};
}
