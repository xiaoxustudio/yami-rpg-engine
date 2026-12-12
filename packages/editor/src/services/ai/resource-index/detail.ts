import { File } from '@app/file/file-system-core.ts';
import { Codec } from '@app/engine/codec/codec.ts';
import type { ResourceDetail, ResourceRecord } from './types.ts';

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

const fileGet = (path: string, type: string): Promise<unknown> | null => {
	const get = File.get;
	if (!get) return null;
	try {
		return get.call(File, { path, type }) as Promise<unknown>;
	} catch {
		return null;
	}
};

const readJson = async (path: string): Promise<Record<string, unknown> | null> => {
	const result = await fileGet(path, 'json');
	return result && typeof result === 'object' ? (result as Record<string, unknown>) : null;
};

const compactArray = (value: unknown, limit = 8): Array<string | number> => {
	if (!Array.isArray(value)) return [];
	const result: Array<string | number> = [];
	for (const item of value) {
		if (typeof item === 'string' || typeof item === 'number') result.push(item);
		if (result.length >= limit) break;
	}
	return result;
};

const countOf = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

const scalar = (value: unknown): string | number | boolean | null =>
	typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
		? value
		: null;

const actorDetail = async (record: ResourceRecord): Promise<ResourceDetail | null> => {
	const data = await readJson(record.path);
	if (!data) return null;
	const fields = {
		portrait: scalar(data.portrait),
		clip: compactArray(data.clip),
		animationId: scalar(data.animationId),
		idleMotion: scalar(data.idleMotion),
		moveMotion: scalar(data.moveMotion),
		passable: scalar(data.passage),
		speed: scalar(data.speed),
		shape: scalar(data.shape),
		size: scalar(data.size),
		weight: scalar(data.weight),
		immovable: scalar(data.immovable),
		sprites: countOf(data.sprites),
		attributes: compactArray(data.attributes),
		skills: compactArray(data.skills),
		equipments: compactArray(data.equipments),
		inventory: compactArray(data.inventory),
		events: countOf(data.events)
	};
	return { fields, summary: '' };
};

const tilesetDetail = async (record: ResourceRecord): Promise<ResourceDetail | null> => {
	const data = await readJson(record.path);
	if (!data) return null;
	const priorities = Array.isArray(data.priorities) ? data.priorities : [];
	const terrains = Array.isArray(data.terrains) ? data.terrains : [];
	const tags = Array.isArray(data.tags) ? data.tags : [];
	const templates = new Set<string>();
	if (Array.isArray(data.tiles)) {
		for (const tile of data.tiles) {
			if (tile && typeof tile === 'object') {
				const template = (tile as { template?: unknown }).template;
				if (typeof template === 'string') templates.add(template);
			}
		}
	}
	const distinct = (values: unknown[]): number => new Set(values).size;
	const fields = {
		type: scalar(data.type),
		image: scalar(data.image),
		width: scalar(data.width),
		height: scalar(data.height),
		tileWidth: scalar(data.tileWidth),
		tileHeight: scalar(data.tileHeight),
		globalOffsetX: scalar(data.globalOffsetX),
		globalOffsetY: scalar(data.globalOffsetY),
		globalPriority: scalar(data.globalPriority),
		priorityDistinct: distinct(priorities),
		terrainDistinct: distinct(terrains),
		tagDistinct: distinct(tags),
		templates: [...templates],
		tiles: countOf(data.tiles)
	};
	return { fields, summary: '' };
};

const sceneObjects = (
	objects: SceneObject[],
	sceneId: string,
	sceneName: string,
	parentPath: string,
	out: NonNullable<ResourceDetail['objects']>
): void => {
	for (const object of objects) {
		const objectClass = typeof object.class === 'string' ? object.class : '';
		const name = typeof object.name === 'string' ? object.name : '';
		const path = `${parentPath}/${name || objectClass}`;
		if (objectClass && objectClass !== 'folder') {
			const fields: Record<string, unknown> = {
				class: objectClass,
				sceneId,
				sceneName,
				path,
				x: scalar(object.x),
				y: scalar(object.y),
				width: scalar(object.width),
				height: scalar(object.height)
			};
			if (object.tilesetMap && typeof object.tilesetMap === 'object') {
				fields.tilesets = Object.values(
					object.tilesetMap as Record<string, unknown>
				).filter((value): value is string => typeof value === 'string');
			}
			out.push({
				id:
					typeof object.presetId === 'string' && object.presetId
						? object.presetId
						: `${sceneId}:${path}`,
				name: name || objectClass,
				path,
				fields
			});
		}
		if (Array.isArray(object.children)) {
			sceneObjects(object.children, sceneId, sceneName, path, out);
		}
	}
};

const sceneDetail = async (record: ResourceRecord): Promise<ResourceDetail | null> => {
	const text = await fileGet(record.path, 'text');
	if (typeof text !== 'string') return null;
	let data: Record<string, unknown>;
	try {
		const decoded = Codec.decodeScene ? Codec.decodeScene(text as never) : JSON.parse(text);
		if (!decoded || typeof decoded !== 'object') return null;
		data = decoded as Record<string, unknown>;
	} catch {
		return null;
	}
	const sceneId = record.id;
	const sceneName = record.name;
	const objects = Array.isArray(data.objects) ? (data.objects as SceneObject[]) : [];
	const tilesets = new Set<string>();
	const countClasses = (nodes: SceneObject[]): Record<string, number> => {
		const counts: Record<string, number> = {};
		for (const node of nodes) {
			const key = typeof node.class === 'string' ? node.class : '';
			if (key) counts[key] = (counts[key] ?? 0) + 1;
			if (node.tilesetMap && typeof node.tilesetMap === 'object') {
				for (const value of Object.values(node.tilesetMap)) {
					if (typeof value === 'string') tilesets.add(value);
				}
			}
			if (Array.isArray(node.children)) {
				const child = countClasses(node.children);
				for (const [name, count] of Object.entries(child)) {
					counts[name] = (counts[name] ?? 0) + count;
				}
			}
		}
		return counts;
	};
	const fields = {
		width: scalar(data.width),
		height: scalar(data.height),
		tileWidth: scalar(data.tileWidth),
		tileHeight: scalar(data.tileHeight),
		objects: objects.length,
		classes: countClasses(objects),
		tilesets: [...tilesets],
		events: countOf(data.events),
		scripts: countOf(data.scripts)
	};
	const childObjects: NonNullable<ResourceDetail['objects']> = [];
	sceneObjects(objects, sceneId, sceneName, sceneName, childObjects);
	return { fields, summary: '', objects: childObjects };
};

const genericDetail = async (record: ResourceRecord): Promise<ResourceDetail | null> => {
	const data = await readJson(record.path);
	if (!data) return null;
	const fields: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(data)) {
		if (Object.keys(fields).length >= 10) break;
		if (
			value === null ||
			typeof value === 'string' ||
			typeof value === 'number' ||
			typeof value === 'boolean'
		) {
			fields[key] = value;
			continue;
		}
		if (Array.isArray(value)) fields[key] = value.length;
	}
	return { fields, summary: '' };
};

export async function loadResourceDetail(record: ResourceRecord): Promise<ResourceDetail | null> {
	switch (record.kind) {
		case 'actor':
			return actorDetail(record);
		case 'scene':
			return sceneDetail(record);
		case 'tileset':
			return tilesetDetail(record);
		case 'item':
		case 'skill':
		case 'state':
		case 'equipment':
		case 'trigger':
		case 'event':
		case 'script':
		case 'animation':
		case 'particle':
			return genericDetail(record);
		default:
			return null;
	}
}
