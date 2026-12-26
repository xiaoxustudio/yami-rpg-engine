import type { Plugin, ResolvedConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import {
	PLUGIN_CONFIG_FILES,
	hasPluginManifestSource,
	readPluginManifest
} from '@open-yami/plugin-cli';

const VIRTUAL_ID = 'virtual:yami-dev-plugins';
const RESOLVED_ID = '\0virtual:yami-dev-plugins';

interface DevPluginInfo {
	id: string;
	dir: string;
	entryFile?: string;
	manifest: Record<string, unknown>;
}

function resolveEntry(dir: string, manifest: Record<string, unknown>): string | null {
	const candidates: string[] = [];
	if (typeof manifest.devEntry === 'string') candidates.push(manifest.devEntry);
	candidates.push('src/index.ts');
	const entries = manifest.entries;
	if (entries && typeof entries === 'object') {
		const editor = (entries as { editor?: unknown }).editor;
		if (typeof editor === 'string') candidates.push(editor);
	}
	for (const candidate of candidates) {
		const full = path.resolve(dir, candidate);
		if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
	}
	return null;
}

function isDirectory(file: string): boolean {
	try {
		return fs.statSync(file).isDirectory();
	} catch {
		return false;
	}
}

function resolveInputDir(raw: string, roots: string[]): string | null {
	if (path.isAbsolute(raw)) return isDirectory(raw) ? raw : null;
	for (const root of roots) {
		const candidate = path.resolve(root, raw);
		if (isDirectory(candidate)) return candidate;
	}
	return null;
}

function collectPluginDirs(spec: string | undefined, roots: string[]): string[] {
	if (!spec) return [];
	const dirs: string[] = [];
	const seen = new Set<string>();
	const push = (dir: string): void => {
		const normalized = path.resolve(dir);
		if (seen.has(normalized)) return;
		seen.add(normalized);
		dirs.push(normalized);
	};
	for (const raw of spec.split(path.delimiter)) {
		const entryText = raw.trim();
		if (!entryText) continue;
		const dir = resolveInputDir(entryText, roots);
		if (!dir) continue;
		if (hasPluginManifestSource(dir)) {
			push(dir);
			continue;
		}
		for (const child of fs.readdirSync(dir, { withFileTypes: true })) {
			if (!child.isDirectory()) continue;
			const childDir = path.join(dir, child.name);
			if (hasPluginManifestSource(childDir)) push(childDir);
		}
	}
	return dirs;
}

function toFsUrl(file: string): string {
	return '/@fs/' + file.replace(/\\/g, '/').replace(/^\/+/, '');
}

async function discover(
	rawSpec: string | undefined,
	roots: string[],
	defaultDirs: string[] = []
): Promise<DevPluginInfo[]> {
	const result: DevPluginInfo[] = [];
	const ids = new Set<string>();
	const dirs = [...collectPluginDirs(rawSpec, roots)];
	const seen = new Set(dirs.map((dir) => path.resolve(dir)));
	for (const dir of defaultDirs) {
		const normalized = path.resolve(dir);
		if (seen.has(normalized)) continue;
		seen.add(normalized);
		dirs.push(normalized);
	}
	const loaded = await Promise.all(
		dirs.map(async (dir) => {
			if (!hasPluginManifestSource(dir)) return null;
			try {
				return { dir, manifest: await readPluginManifest(dir) };
			} catch (error) {
				console.warn(
					`[yami] 无法读取插件配置，已跳过：${dir}`,
					error instanceof Error ? error.message : error
				);
				return null;
			}
		})
	);
	for (const entry of loaded) {
		if (!entry) continue;
		const { dir, manifest } = entry;
		const id = typeof manifest.id === 'string' ? manifest.id : '';
		if (!id) {
			console.warn(`[yami] 插件目录缺少 manifest.id，已跳过：${dir}`);
			continue;
		}
		if (ids.has(id)) {
			console.warn(`[yami] 重复的开发插件 id "${id}"，已跳过：${dir}`);
			continue;
		}
		const entryFile = resolveEntry(dir, manifest) ?? undefined;
		if (!entryFile && manifest.kind === 'editor') {
			console.warn(
				`[yami] 插件 "${id}" 找不到开发入口（devEntry / src/index.ts / entries.editor）`
			);
			continue;
		}
		ids.add(id);
		result.push({ id, dir, entryFile, manifest });
	}
	return result;
}

export interface YamiDevPluginsOptions {
	envVar?: string;
}

export function yamiDevPlugins(options: YamiDevPluginsOptions = {}): Plugin {
	const envVar = options.envVar ?? 'YAMI_PLUGIN_DIRS';
	let config: ResolvedConfig | null = null;
	let plugins: DevPluginInfo[] = [];

	return {
		name: 'yami-dev-plugins',

		async configResolved(resolved) {
			config = resolved;
			const repoRoot = path.resolve(resolved.root, '../..');
			const defaults = collectPluginDirs(path.join(repoRoot, 'plugins'), [repoRoot]);
			plugins = await discover(
				process.env[envVar],
				[process.cwd(), resolved.root, repoRoot],
				defaults
			);
			if (plugins.length === 0) return;
			if (resolved.command === 'serve') {
				const allowed = new Set(resolved.server.fs.allow);
				for (const plugin of plugins) allowed.add(plugin.dir);
				resolved.server.fs.allow = [...allowed];
				resolved.logger.info(
					`[yami] 开发插件已挂载：${plugins.map((entry) => `${entry.id} (${entry.dir})`).join(', ')}`,
					{ timestamp: true }
				);
			}
		},

		configureServer(server) {
			if (server.config.command !== 'serve') return;
			for (const plugin of plugins) {
				server.watcher.add(plugin.dir);
				if (!server.config.server.fs.allow.includes(plugin.dir)) {
					server.config.server.fs.allow.push(plugin.dir);
				}
			}
			const refreshManifest = async (file: string): Promise<void> => {
				const base = path.basename(file);
				if (base !== 'package.json' && !PLUGIN_CONFIG_FILES.includes(base)) return;
				const dir = path.resolve(path.dirname(file));
				const index = plugins.findIndex((entry) => path.resolve(entry.dir) === dir);
				if (index === -1) return;
				const previous = plugins[index];
				let manifest: Record<string, unknown>;
				try {
					manifest = await readPluginManifest(dir);
				} catch (error) {
					console.warn(
						`[yami] 插件 manifest 更新失败：${dir}`,
						error instanceof Error ? error.message : error
					);
					return;
				}
				const id = typeof manifest.id === 'string' ? manifest.id : '';
				if (!id) return;
				const entryFile = resolveEntry(dir, manifest) ?? undefined;
				if (!entryFile && manifest.kind === 'editor') return;
				plugins[index] = { ...previous, id, manifest, entryFile };
				const virtual = server.moduleGraph.getModuleById(RESOLVED_ID);
				if (virtual) server.moduleGraph.invalidateModule(virtual);
				server.ws.send({
					type: 'custom',
					event: 'yami:plugin-manifest',
					data: {
						id,
						previousId: previous.id,
						dir,
						entryUrl: entryFile ? toFsUrl(entryFile) : '',
						manifest
					}
				});
				server.config.logger.info(`[yami] 插件 manifest 已更新：${id} (${dir})`, {
					timestamp: true
				});
			};
			server.watcher.on('change', (file) => {
				void refreshManifest(file);
			});
		},

		resolveId(id) {
			return id === VIRTUAL_ID ? RESOLVED_ID : null;
		},

		load(id) {
			if (id !== RESOLVED_ID) return null;
			if (config?.command !== 'serve') {
				return 'export const devPlugins = [];\nexport default devPlugins;';
			}
			const sources = plugins.map((plugin) => ({
				id: plugin.id,
				dir: plugin.dir,
				entryUrl: plugin.entryFile ? toFsUrl(plugin.entryFile) : '',
				manifest: plugin.manifest
			}));
			return `export const devPlugins = ${JSON.stringify(sources)};\nexport default devPlugins;`;
		},

		transform(code, id) {
			if (config?.command !== 'serve') return null;
			const file = id.split('?')[0];
			const plugin = plugins.find(
				(entry) =>
					entry.entryFile !== undefined &&
					path.resolve(file) === path.resolve(entry.entryFile)
			);
			if (!plugin) return null;
			if (code.includes('import.meta.hot.accept')) return null;
			return {
				code:
					`${code}\n;if (import.meta.hot) { import.meta.hot.accept((next) => { ` +
					`window.dispatchEvent(new CustomEvent('yami:plugin-hot', { detail: { pluginId: ${JSON.stringify(plugin.id)}, module: next } })); }); }\n`,
				map: null
			};
		}
	};
}
