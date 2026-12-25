import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const SHARED_MODULES: Record<string, string> = {
	vue: '@yami-shared/vue',
	pinia: '@yami-shared/pinia',
	'vue-i18n': '@yami-shared/vue-i18n',
	'@yami/plugin-sdk': '@yami-shared/plugin-sdk',
	'@yami/plugin-sdk/vue': '@yami-shared/plugin-sdk-vue',
	'@yami/plugin-host': '@yami-shared/plugin-host',
	'@yami/ui-kit': '@yami-shared/ui-kit'
};

const RUNTIME_SCRIPT_GUID_RE = /^[0-9a-f]{16}$/;

function runtimeScriptTarget(script: string, id: string): string {
	const directory = path.posix.dirname(script);
	const filename = path.posix.basename(script);
	if (/\.[0-9a-f]{16}\.\w+$/.test(filename)) return script;
	const extension = path.posix.extname(filename);
	const stem = filename.slice(0, filename.length - extension.length);
	const guid = RUNTIME_SCRIPT_GUID_RE.test(id)
		? id
		: createHash('sha256').update(`${id}:${script}`).digest('hex').slice(0, 16);
	return path.posix.join(directory, `${stem}.${guid}${extension}`);
}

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

export function builtManifest(
	manifest: Record<string, unknown>,
	options: { editor?: boolean } = {}
): Record<string, unknown> {
	const entries =
		manifest.entries && typeof manifest.entries === 'object' && !Array.isArray(manifest.entries)
			? (manifest.entries as Record<string, unknown>)
			: {};
	const next: Record<string, unknown> = {
		...manifest,
		entries: options.editor === true ? { ...entries, editor: './editor.js' } : { ...entries }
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
			const pluginRoot = path.resolve(root, '..');
			const manifest = readPluginManifest(pluginRoot);
			const next = builtManifest(manifest, { editor: true });
			const contributes =
				manifest.contributes && typeof manifest.contributes === 'object'
					? (manifest.contributes as Record<string, unknown>)
					: {};
			const runtimeScripts: Array<{ source: string; target: string }> = [];
			for (const point of [
				'runtime.plugins',
				'runtime.commands',
				'runtime.commandGroups',
				'runtime.scripts'
			]) {
				const entries = contributes[point];
				if (!Array.isArray(entries)) continue;
				for (const entry of entries) {
					if (!entry || typeof entry !== 'object') continue;
					const candidates: unknown[] = [entry];
					if (point === 'runtime.commandGroups') {
						const commands = (entry as { commands?: unknown }).commands;
						if (Array.isArray(commands)) candidates.push(...commands);
					}
					for (const candidate of candidates) {
						if (
							!candidate ||
							typeof candidate !== 'object' ||
							typeof (candidate as { script?: unknown }).script !== 'string'
						) {
							continue;
						}
						const script = (candidate as { script: string }).script;
						const id =
							typeof (candidate as { id?: unknown }).id === 'string'
								? (candidate as { id: string }).id
								: '';
						runtimeScripts.push({
							source: script,
							target: runtimeScriptTarget(script, id)
						});
					}
				}
			}
			if (manifest.kind !== 'editor') {
				const templateRoot = path.resolve(root, 'template');
				let targetDir = '';
				for (const script of runtimeScripts) {
					targetDir = path.posix.dirname(script.target);
					const source = path.resolve(
						pluginRoot,
						'runtime',
						path.basename(script.source)
					);
					if (!fs.existsSync(source)) {
						throw new Error(
							`[yami] runtime script "${script.source}" source is missing (${source})`
						);
					}
					const destination = path.resolve(templateRoot, ...script.target.split('/'));
					fs.mkdirSync(path.dirname(destination), { recursive: true });
					fs.copyFileSync(source, destination);
				}
				const assetsDir = path.resolve(pluginRoot, 'assets');
				if (fs.existsSync(assetsDir) && targetDir) {
					const assetsTarget = path.resolve(templateRoot, ...targetDir.split('/'));
					fs.mkdirSync(assetsTarget, { recursive: true });
					for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
						if (!entry.isFile()) continue;
						fs.copyFileSync(
							path.join(assetsDir, entry.name),
							path.join(assetsTarget, entry.name)
						);
					}
				}
				next.entries = {
					...(next.entries as Record<string, unknown>),
					editor: './editor.js',
					template: './template'
				};
			}
			if (manifest.kind === 'editor' && fs.existsSync(path.join(root, 'editor.css'))) {
				const entries =
					next.entries && typeof next.entries === 'object'
						? (next.entries as Record<string, unknown>)
						: {};
				next.entries = { ...entries, editor: './editor.js', style: './editor.css' };
			}
			fs.writeFileSync(
				path.join(root, 'manifest.json'),
				JSON.stringify(next, null, '\t') + '\n'
			);
		}
	};
}
