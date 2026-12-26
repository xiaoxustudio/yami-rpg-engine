import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { PluginManifest } from '@open-yami/plugin-sdk';

export const SHARED_MODULES: Record<string, string> = {
	vue: '@open-yami-shared/vue',
	pinia: '@open-yami-shared/pinia',
	'vue-i18n': '@open-yami-shared/vue-i18n',
	'@open-yami/plugin-sdk': '@open-yami-shared/plugin-sdk',
	'@open-yami/plugin-sdk/vue': '@open-yami-shared/plugin-sdk-vue',
	'@open-yami/plugin-host': '@open-yami-shared/plugin-host',
	'@open-yami/ui-kit': '@open-yami-shared/ui-kit'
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

export const PLUGIN_CONFIG_FILES = [
	'ymext.config.ts',
	'ymext.config.mts',
	'ymext.config.cts',
	'ymext.config.js',
	'ymext.config.mjs',
	'ymext.config.cjs',
	'ymext.config.json'
];

const CLI_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDITOR_DIR = path.resolve(CLI_ROOT, '../editor');

export interface PluginConfigObject {
	manifest: PluginManifest;
}

export interface PluginConfigPlugin {
	plugin: PluginManifest;
}

export interface PluginConfigYami {
	yami: { plugin: PluginManifest };
}

export type PluginConfigInput =
	| PluginManifest
	| PluginConfigObject
	| PluginConfigPlugin
	| PluginConfigYami;

export function definePluginConfig<T extends PluginConfigInput>(config: T): T {
	return config;
}

export { definePluginConfig as defineConfig };

export type PluginConfigFactory = () => PluginConfigInput | Promise<PluginConfigInput>;

export function findPluginConfigFile(root: string): string | null {
	for (const name of PLUGIN_CONFIG_FILES) {
		const full = path.join(root, name);
		if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
	}
	return null;
}

function resolveModuleFrom(specifier: string, root: string): string | null {
	const candidates = [root, EDITOR_DIR, CLI_ROOT, process.cwd()];
	for (const candidate of candidates) {
		try {
			return createRequire(path.join(candidate, 'package.json')).resolve(specifier);
		} catch {
			continue;
		}
	}
	return null;
}

async function loadConfigModule(file: string, root: string): Promise<unknown> {
	if (file.endsWith('.json')) {
		return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
	}
	const vitePath = resolveModuleFrom('vite', root);
	if (vitePath) {
		try {
			const vite = (await import(pathToFileURL(vitePath).href)) as {
				loadConfigFromFile?: (
					env: { command: string; mode: string },
					configFile?: string,
					configRoot?: string,
					logLevel?: string
				) => Promise<{ config?: unknown } | null>;
			};
			if (typeof vite.loadConfigFromFile === 'function') {
				const loaded = await vite.loadConfigFromFile(
					{ command: 'build', mode: 'production' },
					file,
					root,
					'silent'
				);
				return loaded?.config;
			}
		} catch (error) {
			throw new Error(
				`[yami] 加载插件配置失败 ${file}: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
	const require = createRequire(file);
	if (file.endsWith('.cjs') || file.endsWith('.cts')) {
		const loaded = require(file) as unknown;
		return loaded && typeof loaded === 'object' && 'default' in loaded
			? (loaded as { default: unknown }).default
			: loaded;
	}
	const loaded = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
	return loaded && typeof loaded === 'object' && 'default' in loaded
		? (loaded as { default: unknown }).default
		: loaded;
}

async function normalizePluginConfig(file: string, raw: unknown): Promise<Record<string, unknown>> {
	let value = raw;
	if (
		value &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		'default' in value &&
		(value as { default?: unknown }).default !== undefined
	) {
		value = (value as { default: unknown }).default;
	}
	if (typeof value === 'function') {
		value = await (value as () => unknown)();
	}
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new Error(`[yami] ${file} 必须默认导出插件 manifest 对象或 { manifest } 配置`);
	}
	const record = value as Record<string, unknown>;
	if (record.manifest && typeof record.manifest === 'object' && !Array.isArray(record.manifest)) {
		return record.manifest as Record<string, unknown>;
	}
	if (record.plugin && typeof record.plugin === 'object' && !Array.isArray(record.plugin)) {
		return record.plugin as Record<string, unknown>;
	}
	const yami = record.yami;
	if (yami && typeof yami === 'object' && !Array.isArray(yami)) {
		const plugin = (yami as { plugin?: unknown }).plugin;
		if (plugin && typeof plugin === 'object' && !Array.isArray(plugin)) {
			return plugin as Record<string, unknown>;
		}
	}
	return record;
}

export function hasPluginManifestSource(root: string): boolean {
	if (findPluginConfigFile(root)) return true;
	const pkgPath = path.join(root, 'package.json');
	if (!fs.existsSync(pkgPath)) return false;
	try {
		const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
			yami?: { plugin?: unknown };
		};
		const manifest = pkg?.yami?.plugin;
		return Boolean(manifest && typeof manifest === 'object' && !Array.isArray(manifest));
	} catch {
		return false;
	}
}

export async function readPluginManifest(root: string): Promise<Record<string, unknown>> {
	const configFile = findPluginConfigFile(root);
	if (configFile) {
		let raw: unknown;
		try {
			raw = await loadConfigModule(configFile, root);
		} catch (error) {
			if (error instanceof Error && error.message.startsWith('[yami] 加载插件配置失败')) {
				throw error;
			}
			throw new Error(
				`[yami] 加载插件配置失败 ${configFile}: ${error instanceof Error ? error.message : String(error)}`
			);
		}
		return normalizePluginConfig(configFile, raw);
	}
	const pkgPath = path.join(root, 'package.json');
	if (!fs.existsSync(pkgPath)) {
		throw new Error(`[yami] ${root} 缺少 ymext.config.ts 等插件配置或 package.json`);
	}
	const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
		yami?: { plugin?: unknown };
	};
	const manifest = pkg?.yami?.plugin;
	if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
		throw new Error(
			`[yami] ${pkgPath} 缺少 yami.plugin manifest（或添加 ymext.config.ts 等插件配置）`
		);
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
	config: (userConfig: { root?: string }) => Promise<{ build: Record<string, unknown> }>;
	writeBundle: (options: { dir?: string }) => Promise<void>;
} {
	return {
		name: 'yami-plugin-build',
		enforce: 'pre',
		async config(userConfig) {
			const root = userConfig.root ? path.resolve(userConfig.root) : process.cwd();
			const manifest = await readPluginManifest(root);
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
		async writeBundle(options) {
			const root = options.dir ? path.resolve(options.dir) : path.resolve('dist');
			const pluginRoot = path.resolve(root, '..');
			const manifest = await readPluginManifest(pluginRoot);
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
