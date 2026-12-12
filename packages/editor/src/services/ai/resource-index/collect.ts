import { Data } from '@app/data/data-object.ts';
import { getEditorStore } from '@app/stores/editor';
import { addTokens } from './tokens.ts';
import type { ResourceKind, ResourceRecord } from './types.ts';

interface ManifestEntry {
	path?: unknown;
	file?: { basename?: unknown };
	guid?: unknown;
}

interface ManifestSource {
	guidMap?: Record<string, ManifestEntry>;
	actors?: ManifestEntry[];
	skills?: ManifestEntry[];
	triggers?: ManifestEntry[];
	items?: ManifestEntry[];
	equipments?: ManifestEntry[];
	states?: ManifestEntry[];
	events?: ManifestEntry[];
	scenes?: ManifestEntry[];
	tilesets?: ManifestEntry[];
	ui?: ManifestEntry[];
	animations?: ManifestEntry[];
	particles?: ManifestEntry[];
	script?: ManifestEntry[];
}

interface SceneObject {
	class?: unknown;
	name?: unknown;
	presetId?: unknown;
	x?: unknown;
	y?: unknown;
	width?: unknown;
	height?: unknown;
	tilesetMap?: unknown;
	children?: SceneObject[];
}

const FILE_KINDS: Array<[keyof ManifestSource, ResourceKind]> = [
	['actors', 'actor'],
	['skills', 'skill'],
	['triggers', 'trigger'],
	['items', 'item'],
	['equipments', 'equipment'],
	['states', 'state'],
	['events', 'event'],
	['script', 'script'],
	['scenes', 'scene'],
	['tilesets', 'tileset'],
	['ui', 'ui'],
	['animations', 'animation'],
	['particles', 'particle']
];

const MAP_KEYS: Partial<Record<ResourceKind, string>> = {
	actor: 'actors',
	skill: 'skills',
	trigger: 'triggers',
	item: 'items',
	equipment: 'equipments',
	state: 'states',
	event: 'events',
	script: 'scripts',
	scene: 'scenes',
	tileset: 'tilesets',
	ui: 'ui',
	animation: 'animations',
	particle: 'particles'
};

const LABELS: Record<ResourceKind, string> = {
	actor: '角色',
	scene: '场景',
	'scene-object': '场景对象',
	tileset: '图块',
	autotile: '自动图块',
	item: '物品',
	skill: '技能',
	state: '状态',
	equipment: '装备',
	trigger: '触发器',
	event: '事件',
	script: '脚本',
	ui: 'UI 文件',
	animation: '动画',
	particle: '粒子',
	variable: '变量',
	team: '队伍',
	attribute: '属性',
	enumeration: '枚举',
	project: '项目'
};

const manifestOf = (): ManifestSource =>
	(Data.manifest as unknown as ManifestSource | null | undefined) ?? {};

const basenameOf = (path: string): string => {
	const match = /[^\\/]+$/.exec(path);
	return match ? match[0] : path;
};

const guidOfPath = (path: string): string => {
	const match = /\.([0-9a-f]{16})\.[^.\\/]+$/i.exec(path);
	return match ? match[1].toLowerCase() : '';
};

const nameOfPath = (path: string): string => {
	const base = basenameOf(path);
	const withoutExtension = base.replace(/\.[^.]+$/, '');
	return withoutExtension.replace(/\.[0-9a-f]{16}$/i, '');
};

const scalar = (value: unknown): string | number | boolean | null => {
	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
		return value;
	}
	return null;
};

const countOf = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

const tokensOf = (values: Array<string | undefined>): string[] => {
	const tokens = new Set<string>();
	addTokens(tokens, values);
	return [...tokens];
};

const summaryOf = (fields: Record<string, unknown>): string => {
	const parts: string[] = [];
	for (const [key, value] of Object.entries(fields)) {
		if (parts.length >= 5) break;
		if (value === null || value === undefined || value === '') continue;
		if (Array.isArray(value)) {
			parts.push(`${key}=${value.slice(0, 5).join(',')}`);
			continue;
		}
		if (typeof value === 'object') continue;
		parts.push(`${key}=${String(value as string | number | boolean)}`);
	}
	return parts.join('; ');
};

export const buildSummary = (
	kind: ResourceKind,
	name: string,
	fields: Record<string, unknown>
): string => `${LABELS[kind]} · ${name || ''}${summaryOf(fields) ? ` · ${summaryOf(fields)}` : ''}`;

export const makeRecord = (
	kind: ResourceKind,
	id: string,
	name: string,
	path: string,
	fields: Record<string, unknown>,
	loaded: boolean
): ResourceRecord => {
	const guid = guidOfPath(path) || id;
	const aliases = [
		name,
		basenameOf(path),
		typeof fields.class === 'string' ? fields.class : '',
		typeof fields.type === 'string' ? fields.type : ''
	].filter((value): value is string => value.length > 0);
	return {
		key: `${kind}:${id}`,
		kind,
		id,
		name,
		path,
		aliases,
		tokens: tokensOf([id, name, path, ...aliases, LABELS[kind]]),
		summary: buildSummary(kind, name || id, fields),
		fields,
		source: {
			guid,
			path,
			loaded
		},
		updatedAt: Date.now()
	};
};

const actorFields = (data: Record<string, unknown>): Record<string, unknown> => ({
	portrait: scalar(data.portrait),
	animationId: scalar(data.animationId),
	idleMotion: scalar(data.idleMotion),
	moveMotion: scalar(data.moveMotion),
	passage: scalar(data.passage),
	speed: scalar(data.speed),
	shape: scalar(data.shape),
	size: scalar(data.size),
	weight: scalar(data.weight),
	immovable: scalar(data.immovable),
	sprites: countOf(data.sprites),
	attributes: countOf(data.attributes),
	skills: countOf(data.skills),
	equipments: countOf(data.equipments),
	inventory: countOf(data.inventory),
	events: countOf(data.events)
});

const sceneObjectRecord = (
	sceneId: string,
	sceneName: string,
	object: SceneObject,
	parentPath: string,
	scenePath: string
): ResourceRecord | null => {
	const elementClass = typeof object.class === 'string' ? object.class : '';
	if (!elementClass || elementClass === 'folder') return null;
	const name = typeof object.name === 'string' ? object.name : '';
	const id =
		typeof object.presetId === 'string' && object.presetId
			? object.presetId
			: `${sceneId}:${parentPath}/${name || elementClass}`;
	const path = `${parentPath}/${name || elementClass}`;
	const fields: Record<string, unknown> = {
		class: elementClass,
		sceneId,
		sceneName,
		path,
		x: scalar(object.x),
		y: scalar(object.y),
		width: scalar(object.width),
		height: scalar(object.height)
	};
	if (object.tilesetMap && typeof object.tilesetMap === 'object') {
		fields.tilesets = Object.values(object.tilesetMap as Record<string, unknown>).filter(
			(value): value is string => typeof value === 'string'
		);
	}
	const record = makeRecord('scene-object', id, name, path, fields, true);
	record.source.path = scenePath;
	record.source.guid = guidOfPath(scenePath) || id;
	return record;
};

const collectSceneObjects = (
	sceneId: string,
	sceneName: string,
	scenePath: string,
	objects: SceneObject[],
	parentPath: string,
	out: ResourceRecord[]
): void => {
	for (const object of objects) {
		const path = `${parentPath}/${typeof object.name === 'string' ? object.name : ''}`;
		const record = sceneObjectRecord(sceneId, sceneName, object, parentPath, scenePath);
		if (record) out.push(record);
		if (Array.isArray(object.children)) {
			collectSceneObjects(sceneId, sceneName, scenePath, object.children, path, out);
		}
	}
};

const collectVariables = (nodes: unknown, parentPath: string, out: ResourceRecord[]): void => {
	if (!Array.isArray(nodes)) return;
	for (const node of nodes as Array<{
		id?: unknown;
		name?: unknown;
		value?: unknown;
		note?: unknown;
		children?: unknown;
	}>) {
		const id = typeof node.id === 'string' ? node.id : '';
		const name = typeof node.name === 'string' ? node.name : '';
		const path = `${parentPath}/${name}`;
		if (id) {
			out.push(
				makeRecord(
					'variable',
					id,
					name,
					path,
					{
						path,
						type: typeof node.value === 'string' ? 'string' : typeof node.value,
						note: typeof node.note === 'string' ? node.note : ''
					},
					true
				)
			);
		}
		collectVariables(node.children, path, out);
	}
};

const collectAttributeLike = (
	kind: 'attribute' | 'enumeration',
	values: unknown,
	out: ResourceRecord[]
): void => {
	if (!Array.isArray(values)) return;
	const walk = (nodes: unknown[]): void => {
		for (const node of nodes as Array<{
			id?: unknown;
			name?: unknown;
			key?: unknown;
			children?: unknown;
		}>) {
			const id = typeof node.id === 'string' ? node.id : '';
			const name = typeof node.name === 'string' ? node.name : '';
			if (id) {
				out.push(
					makeRecord(
						kind,
						id,
						name,
						name,
						{
							name,
							key: typeof node.key === 'string' ? node.key : ''
						},
						true
					)
				);
			}
			if (Array.isArray(node.children)) walk(node.children);
		}
	};
	walk(values);
};

export function collectBasicRecords(): ResourceRecord[] {
	const records: ResourceRecord[] = [];
	const manifest = manifestOf();
	const data = Data as unknown as Record<string, Record<string, Record<string, unknown>>>;
	for (const [manifestKey, kind] of FILE_KINDS) {
		const entries = manifest[manifestKey];
		if (!Array.isArray(entries)) continue;
		for (const entry of entries) {
			const path = typeof entry.path === 'string' ? entry.path : '';
			if (!path) continue;
			const id = guidOfPath(path);
			if (!id) continue;
			const mapKey = MAP_KEYS[kind];
			const loadedData = mapKey ? data[mapKey]?.[id] : undefined;
			let fields: Record<string, unknown> = {};
			let loaded = false;
			if (loadedData && typeof loadedData === 'object') {
				loaded = true;
				switch (kind) {
					case 'actor':
						fields = actorFields(loadedData);
						break;
					case 'scene':
						fields = {
							width: scalar(loadedData.width),
							height: scalar(loadedData.height),
							tileWidth: scalar(loadedData.tileWidth),
							tileHeight: scalar(loadedData.tileHeight),
							objects: countOf(loadedData.objects),
							events: countOf(loadedData.events),
							scripts: countOf(loadedData.scripts)
						};
						break;
					case 'tileset':
						fields = {
							type: scalar(loadedData.type),
							image: scalar(loadedData.image),
							width: scalar(loadedData.width),
							height: scalar(loadedData.height),
							tileWidth: scalar(loadedData.tileWidth),
							tileHeight: scalar(loadedData.tileHeight),
							tiles: countOf(loadedData.tiles),
							priorities: countOf(loadedData.priorities),
							terrains: countOf(loadedData.terrains),
							tags: countOf(loadedData.tags)
						};
						break;
					default:
						fields = {};
						break;
				}
			}
			const record = makeRecord(kind, id, nameOfPath(path), path, fields, loaded);
			records.push(record);
			if (kind === 'scene' && loaded && loadedData) {
				const objects = Array.isArray(loadedData.objects)
					? (loadedData.objects as SceneObject[])
					: [];
				const sceneName = nameOfPath(path);
				collectSceneObjects(id, sceneName, path, objects, sceneName, records);
			}
		}
	}
	const autotileSource = Data.autotiles as unknown as
		| { map?: Record<string, Record<string, unknown>> }
		| Array<Record<string, unknown>>
		| null;
	const autotileMap =
		Array.isArray(autotileSource) || !autotileSource?.map ? null : autotileSource.map;
	const autotiles = Array.isArray(autotileSource)
		? autotileSource
		: autotileMap
			? Object.values(autotileMap)
			: [];
	for (const autotile of autotiles) {
		const id = typeof autotile.id === 'string' ? autotile.id : '';
		if (!id) continue;
		const name = typeof autotile.name === 'string' ? autotile.name : '';
		records.push(
			makeRecord(
				'autotile',
				id,
				name,
				`Data/autotiles.json#${id}`,
				{
					cover: scalar(autotile.cover),
					nodes: countOf(autotile.nodes),
					referencedBy: []
				},
				true
			)
		);
	}
	collectVariables(Data.variables, '', records);
	const teams = Data.teams as unknown as {
		list?: Array<{ id?: unknown; name?: unknown }>;
	} | null;
	for (const team of teams?.list ?? []) {
		const id = typeof team.id === 'string' ? team.id : '';
		if (!id) continue;
		records.push(
			makeRecord(
				'team',
				id,
				typeof team.name === 'string' ? team.name : '',
				`Data/teams.json#${id}`,
				{ members: 0 },
				true
			)
		);
	}
	collectAttributeLike('attribute', Data.attribute, records);
	collectAttributeLike('enumeration', Data.enumeration, records);
	let projectPath = '';
	try {
		const projectConfig = getEditorStore().config as { project?: unknown } | null | undefined;
		projectPath = typeof projectConfig?.project === 'string' ? projectConfig.project : '';
	} catch {
		projectPath = '';
	}
	if (projectPath) {
		const name = nameOfPath(projectPath.replace(/\.yami$/i, ''));
		records.push(
			makeRecord('project', projectPath, name, projectPath, { path: projectPath }, true)
		);
	}
	return records;
}

export function resourceLabel(kind: ResourceKind): string {
	return LABELS[kind];
}
