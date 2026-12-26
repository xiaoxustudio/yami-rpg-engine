import type { PluginManifest } from '@open-yami/plugin-sdk';

export interface InstalledPluginSource {
	id: string;
	version: string;
	manifest: PluginManifest;
	entryUrl?: string;
	styleUrl?: string;
	dir: string;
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

function pluginFileUrl(dirName: string, version: string, entry: string): string {
	return `yami-plugin://${encodeURIComponent(dirName)}/${encodeURIComponent(version)}/${encodeSegments(entry)}`;
}

export async function discoverInstalledPlugins(): Promise<InstalledPluginSource[]> {
	if (typeof window === 'undefined') return [];
	const bridge = window.yami;
	if (!bridge || typeof bridge.invoke.pluginDiscover !== 'function') return [];
	let discovered: Awaited<ReturnType<typeof bridge.invoke.pluginDiscover>>;
	try {
		discovered = await bridge.invoke.pluginDiscover();
	} catch {
		return [];
	}
	if (!Array.isArray(discovered)) return [];
	const result: InstalledPluginSource[] = [];
	for (const item of discovered) {
		if (
			!item ||
			typeof item.id !== 'string' ||
			typeof item.version !== 'string' ||
			typeof item.dirName !== 'string'
		) {
			continue;
		}
		const manifest = item.manifest as unknown as PluginManifest;
		if (!manifest || typeof manifest !== 'object' || manifest.manifestVersion !== 2) continue;
		const entry = typeof item.entry === 'string' ? item.entry : './editor.js';
		const source: InstalledPluginSource = {
			id: item.id,
			version: item.version,
			manifest,
			dir: item.dir
		};
		if (typeof item.entry === 'string' && item.entry.length > 0) {
			source.entryUrl = pluginFileUrl(item.dirName, item.version, entry);
		}
		if (typeof item.style === 'string' && item.style.length > 0) {
			source.styleUrl = pluginFileUrl(item.dirName, item.version, item.style);
		}
		result.push(source);
	}
	result.sort((left, right) => left.id.localeCompare(right.id));
	return result;
}
