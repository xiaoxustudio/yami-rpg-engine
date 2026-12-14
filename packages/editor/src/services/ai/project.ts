import { Data } from '@app/data/data-object.ts';
import { getProjectName } from './context.ts';
import type { ProjectIndex } from './types.ts';

const MAX_ACTORS = 120;
const MAX_VARIABLES = 160;
const MAX_EVENTS = 80;
const MAX_ASSETS = 160;

const ASSET_GROUPS: Array<[string, string]> = [
	['actors', 'actor'],
	['skills', 'skill'],
	['triggers', 'trigger'],
	['items', 'item'],
	['equipments', 'equipment'],
	['states', 'state'],
	['events', 'event'],
	['scenes', 'scene'],
	['ui', 'ui']
];

interface ManifestSource {
	actors?: unknown[];
	events?: unknown[];
	[key: string]: unknown;
}

const manifestOf = (): ManifestSource | null => {
	const manifest = Data.manifest as unknown as ManifestSource | undefined;
	return manifest ?? null;
};

const metaName = (meta: unknown): string => {
	const file = (meta as { file?: { basename?: string } } | null)?.file;
	return typeof file?.basename === 'string' ? file.basename : '';
};

const metaId = (meta: unknown): string => {
	const guid = (meta as { guid?: string } | null)?.guid;
	return typeof guid === 'string' ? guid : '';
};

const metaPath = (meta: unknown): string => {
	const path = (meta as { path?: string } | null)?.path;
	return typeof path === 'string' ? path : '';
};

interface VariableNode {
	name?: string;
	children?: VariableNode[];
}

const flattenVariables = (nodes: VariableNode[] | undefined, out: string[]): void => {
	if (!Array.isArray(nodes)) return;
	for (const node of nodes) {
		if (out.length >= MAX_VARIABLES) return;
		const name = typeof node?.name === 'string' ? node.name : '';
		if (name) out.push(name);
		flattenVariables(node?.children, out);
	}
};

export function buildProjectIndex(): ProjectIndex {
	const manifest = manifestOf();
	const actors = (manifest?.actors ?? [])
		.slice(0, MAX_ACTORS)
		.map((meta) => ({ id: metaId(meta), name: metaName(meta) }))
		.filter((actor) => actor.name);
	const events = (manifest?.events ?? [])
		.slice(0, MAX_EVENTS)
		.map((meta) => metaName(meta))
		.filter(Boolean);
	const variables: string[] = [];
	flattenVariables(Data.variables as unknown as VariableNode[] | undefined, variables);
	const assets: Array<{ type: string; id: string; name: string; path: string }> = [];
	for (const [group, type] of ASSET_GROUPS) {
		if (assets.length >= MAX_ASSETS) break;
		const list = manifest?.[group];
		if (!Array.isArray(list)) continue;
		for (const meta of list) {
			if (assets.length >= MAX_ASSETS) break;
			const name = metaName(meta);
			if (!name) continue;
			assets.push({ type, id: metaId(meta), name, path: metaPath(meta) });
		}
	}
	return {
		name: getProjectName(),
		actors,
		variables,
		events,
		assets,
		truncated:
			(manifest?.actors?.length ?? 0) > MAX_ACTORS ||
			(manifest?.events?.length ?? 0) > MAX_EVENTS ||
			assets.length >= MAX_ASSETS
	};
}

const describeActor = (name: string, id: string, data: unknown): string => {
	const header = `${name}（id: ${id}）`;
	if (!data || typeof data !== 'object') return header;
	const parts: string[] = [];
	for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
		if (parts.length >= 12) break;
		if (Array.isArray(value)) {
			const ids = value
				.map((item) =>
					item && typeof item === 'object'
						? ((item as { id?: unknown; name?: unknown }).id ??
							(item as { name?: unknown }).name)
						: item
				)
				.filter((item) => typeof item === 'string' || typeof item === 'number')
				.slice(0, 16);
			if (ids.length > 0) parts.push(`${key}: ${ids.join(', ')}`);
		} else if (
			typeof value === 'string' ||
			typeof value === 'number' ||
			typeof value === 'boolean'
		) {
			parts.push(`${key}: ${String(value)}`);
		}
	}
	return parts.length === 0 ? header : `${header}\n  ${parts.join('; ')}`;
};

export function findActorDetail(query: string): string | null {
	const keyword = query.trim();
	if (!keyword) return null;
	const actors = manifestOf()?.actors ?? [];
	const meta = actors.find((item) => metaName(item) === keyword || metaId(item) === keyword);
	if (!meta) return null;
	const id = metaId(meta);
	const map = Data.actors as Record<string, unknown> | null | undefined;
	return describeActor(metaName(meta), id, map?.[id]);
}

export function actorNames(): string[] {
	return (manifestOf()?.actors ?? [])
		.map((meta) => metaName(meta))
		.filter(Boolean)
		.slice(0, MAX_ACTORS);
}
