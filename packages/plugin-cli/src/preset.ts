import fs from 'node:fs';
import path from 'node:path';

export const SHARED_MODULES: Record<string, string> = {
	vue: '@yami-shared/vue',
	pinia: '@yami-shared/pinia',
	'vue-i18n': '@yami-shared/vue-i18n',
	'@yami/plugin-sdk': '@yami-shared/plugin-sdk',
	'@yami/plugin-sdk/vue': '@yami-shared/plugin-sdk-vue',
	'@yami/plugin-host': '@yami-shared/plugin-host',
	'@yami/ui-kit': '@yami-shared/ui-kit'
};

export function readPluginManifest(root: string): Record<string, unknown> {
	const pkgPath = path.join(root, 'package.json');
	const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
		yami?: { plugin?: unknown };
	};
	const manifest = pkg?.yami?.plugin;
	if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
		throw new Error(`[yami] ${pkgPath} 缺少 yami.plugin manifest`);
	}
	return manifest as Record<string, unknown>;
}

export function readPluginKind(manifest: Record<string, unknown>): string {
	return typeof manifest.kind === 'string' ? manifest.kind : '';
}

export function resolveSourceEntry(root: string, manifest: Record<string, unknown>): string {
	const candidates: string[] = [];
	if (typeof manifest.devEntry === 'string') candidates.push(manifest.devEntry);
	candidates.push('src/index.ts', 'src/index.tsx', 'src/index.js');
	for (const candidate of candidates) {
		const full = path.resolve(root, candidate);
		if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
	}
	throw new Error(
		`[yami] 插件 "${String(manifest.id)}" 找不到源码入口（devEntry 或 src/index.ts）`
	);
}

export function builtManifest(manifest: Record<string, unknown>): Record<string, unknown> {
	const entries =
		manifest.entries && typeof manifest.entries === 'object' && !Array.isArray(manifest.entries)
			? (manifest.entries as Record<string, unknown>)
			: {};
	const next: Record<string, unknown> = {
		...manifest,
		entries: manifest.kind === 'editor' ? { ...entries, editor: './editor.js' } : { ...entries }
	};
	delete next.devEntry;
	return next;
}

export function yamiPlugin(): {
	name: string;
	enforce: string;
	config: (userConfig: { root?: string }) => { build: Record<string, unknown> };
	writeBundle: (options: { dir?: string }) => void;
} {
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
							assetFileNames: (assetInfo: { names?: string[]; name?: string }) => {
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
			if (manifest.kind === 'editor' && fs.existsSync(path.join(root, 'editor.css'))) {
				const entries =
					next.entries && typeof next.entries === 'object'
						? (next.entries as Record<string, unknown>)
						: {};
				next.entries = { ...entries, style: './editor.css' };
			}
			fs.writeFileSync(
				path.join(root, 'manifest.json'),
				JSON.stringify(next, null, '\t') + '\n'
			);
		}
	};
}
