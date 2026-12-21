import nodeFs from 'node:fs';
import type { Dirent } from 'node:fs';
import nodeOs from 'node:os';
import nodePath from 'node:path';
import type { PluginManifest } from '@yami/plugin-sdk';

export interface InstalledPluginSource {
	id: string;
	version: string;
	manifest: PluginManifest;
	entryUrl: string;
	styleUrl?: string;
	dir: string;
}

export function profilePluginsDir(): string {
	return nodePath.join(nodeOs.homedir(), '.openyami', 'plugins');
}

function compareVersionNames(left: string, right: string): number {
	const a = left
		.split(/[^0-9]+/)
		.filter(Boolean)
		.map(Number);
	const b = right
		.split(/[^0-9]+/)
		.filter(Boolean)
		.map(Number);
	const length = Math.max(a.length, b.length);
	for (let index = 0; index < length; index++) {
		const diff = (a[index] ?? 0) - (b[index] ?? 0);
		if (diff !== 0) return diff;
	}
	return left.localeCompare(right);
}

function encodeSegments(value: string): string {
	return value
		.replace(/^\.\//, '')
		.replace(/\\/g, '/')
		.split('/')
		.filter((segment) => segment.length > 0)
		.map((segment) => encodeURIComponent(segment))
		.join('/');
}

function pluginFileUrl(pluginDirName: string, version: string, entry: string): string {
	return `yami-plugin://${encodeURIComponent(pluginDirName)}/${encodeURIComponent(version)}/${encodeSegments(entry)}`;
}

function readVersionDir(
	pluginDirName: string,
	version: string,
	versionDir: string
): InstalledPluginSource | null {
	try {
		const manifest = JSON.parse(
			nodeFs.readFileSync(nodePath.join(versionDir, 'manifest.json'), 'utf8')
		) as PluginManifest;
		if (!manifest || typeof manifest !== 'object' || typeof manifest.id !== 'string')
			return null;
		if (manifest.manifestVersion !== 1) return null;
		const entries = manifest.entries ?? {};
		const entry = typeof entries.editor === 'string' ? entries.editor : './editor.js';
		const source: InstalledPluginSource = {
			id: manifest.id,
			version,
			manifest,
			entryUrl: pluginFileUrl(pluginDirName, version, entry),
			dir: versionDir
		};
		if (typeof entries.style === 'string') {
			source.styleUrl = pluginFileUrl(pluginDirName, version, entries.style);
		}
		return source;
	} catch {
		return null;
	}
}

export function discoverInstalledPlugins(
	options: { rootDir?: string; requireElectronBridge?: boolean } = {}
): InstalledPluginSource[] {
	const requireBridge = options.requireElectronBridge ?? true;
	if (
		requireBridge &&
		(typeof window === 'undefined' || typeof window.__nodeRequire !== 'function')
	) {
		return [];
	}
	const root = options.rootDir ?? profilePluginsDir();
	let pluginDirs: Dirent[];
	try {
		pluginDirs = nodeFs.readdirSync(root, { withFileTypes: true });
	} catch {
		return [];
	}
	const result: InstalledPluginSource[] = [];
	for (const pluginDir of pluginDirs) {
		if (!pluginDir.isDirectory()) continue;
		const pluginRoot = nodePath.join(root, pluginDir.name);
		let versions: string[];
		try {
			versions = nodeFs
				.readdirSync(pluginRoot, { withFileTypes: true })
				.filter((entry) => entry.isDirectory())
				.map((entry) => entry.name);
		} catch {
			continue;
		}
		versions.sort(compareVersionNames).reverse();
		for (const version of versions) {
			const found = readVersionDir(
				pluginDir.name,
				version,
				nodePath.join(pluginRoot, version)
			);
			if (!found) continue;
			result.push(found);
			break;
		}
	}
	result.sort((a, b) => a.id.localeCompare(b.id));
	return result;
}
