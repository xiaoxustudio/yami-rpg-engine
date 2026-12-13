import { Data } from '@app/data/data-object.ts';
import type { FileMeta } from '@app/data/metadata-manifest.ts';
import { Directory } from '@app/file/directory-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { FS, FSP } from '@app/services/file-system/fs-bridge.ts';
import { GUID } from '@app/services/file-system/guid.ts';
import type { FileItem } from '@app/services/file-system/file-item.ts';
import { getBrowserInstance } from '@app/stores/browser.ts';
import { getInspectorStore } from '@app/stores/inspector';
import type {
	ProjectAttributeValue,
	ProjectCreateOp,
	ProjectDeleteOp,
	ProjectEntityType,
	ProjectRenameOp,
	ProjectUpdateOp
} from './types.ts';

interface EntitySpec {
	ext: string;
	dataMap: string;
	inspectorKey: string;
	inspectorArg?: string;
	attributeGroup: string | null;
}

export const ENTITY_SPECS: Record<ProjectEntityType, EntitySpec> = {
	actor: {
		ext: '.actor',
		dataMap: 'actors',
		inspectorKey: 'fileActor',
		attributeGroup: 'actor'
	},
	skill: {
		ext: '.skill',
		dataMap: 'skills',
		inspectorKey: 'fileSkill',
		attributeGroup: 'skill'
	},
	item: {
		ext: '.item',
		dataMap: 'items',
		inspectorKey: 'fileItem',
		attributeGroup: 'item'
	},
	equipment: {
		ext: '.equip',
		dataMap: 'equipments',
		inspectorKey: 'fileEquipment',
		attributeGroup: 'equipment'
	},
	state: {
		ext: '.state',
		dataMap: 'states',
		inspectorKey: 'fileState',
		attributeGroup: 'state'
	},
	trigger: {
		ext: '.trigger',
		dataMap: 'triggers',
		inspectorKey: 'fileTrigger',
		attributeGroup: null
	},
	event: {
		ext: '.event',
		dataMap: 'events',
		inspectorKey: 'fileEvent',
		inspectorArg: 'global',
		attributeGroup: null
	}
};

const entityDefault = (): Record<string, unknown> => ({
	icon: '',
	clip: [0, 0, 32, 32],
	inherit: '',
	attributes: [],
	events: [],
	scripts: []
});

const FALLBACKS: Record<ProjectEntityType, Record<string, unknown>> = {
	actor: {
		portrait: '',
		clip: [0, 0, 64, 64],
		animationId: '',
		idleMotion: '',
		moveMotion: '',
		rotatable: false,
		passage: 'land',
		speed: 4,
		shape: 'circle',
		size: 0.8,
		weight: 1,
		immovable: true,
		scale: 1,
		priority: 0,
		inherit: '',
		sprites: [],
		attributes: [],
		skills: [],
		equipments: [],
		inventory: [],
		events: [],
		scripts: []
	},
	skill: entityDefault(),
	item: entityDefault(),
	equipment: entityDefault(),
	state: entityDefault(),
	trigger: {
		selector: 'enemy',
		onHitWalls: 'penetrate',
		onHitActors: 'penetrate',
		hitCount: 2,
		shape: { type: 'circle', radius: 0.5 },
		speed: 0,
		hitMode: 'once',
		hitInterval: 0,
		initialDelay: 0,
		effectiveTime: 0,
		duration: 0,
		inherit: '',
		animationId: '',
		motion: '',
		priority: 0,
		offsetY: 0,
		rotatable: true,
		events: [],
		scripts: []
	},
	event: {
		type: 'common',
		enabled: true,
		priority: false,
		namespace: true,
		returnType: 'none',
		description: '',
		parameters: [],
		commands: []
	}
};

const cloneRecord = (value: Record<string, unknown>): Record<string, unknown> =>
	JSON.parse(JSON.stringify(value)) as Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

const absolutePath = (relative: string): string => {
	if (!File.path) throw new Error('文件系统未就绪');
	return File.path(relative);
};

const dataMapOf = (type: ProjectEntityType): Record<string, Record<string, unknown>> | null => {
	const map = (Data as unknown as Record<string, unknown>)[ENTITY_SPECS[type].dataMap];
	return (map as Record<string, Record<string, unknown>> | undefined) ?? null;
};

export function findEntityMeta(type: ProjectEntityType, id: string): FileMeta | null {
	const meta = Data.manifest?.guidMap?.[id];
	if (!meta) return null;
	if (meta.file?.type !== type) return null;
	return meta;
}

async function ensureEntityData(
	type: ProjectEntityType,
	meta: FileMeta
): Promise<Record<string, unknown>> {
	if (meta.file?.promise) await meta.file.promise;
	const data = dataMapOf(type)?.[meta.guid];
	if (!data) throw new Error(`读取 ${type} 数据失败`);
	return data;
}

function defaultData(type: ProjectEntityType): Record<string, unknown> {
	const spec = ENTITY_SPECS[type];
	const created = getInspectorStore().create(spec.inspectorKey, spec.inspectorArg);
	if (isRecord(created)) return cloneRecord(created);
	return cloneRecord(FALLBACKS[type]);
}

function sanitizeName(value: string): string {
	const name = value
		.trim()
		.replace(/[/\\:*?"<>|]/g, '')
		.trim();
	return name.slice(0, 64);
}

function normalizeDir(value: string | undefined): string {
	const raw = (value ?? '')
		.trim()
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '');
	if (!raw) {
		const selected = getSelectedDir();
		return selected || 'Assets';
	}
	if (/^[A-Za-z]:/.test(raw) || raw.split('/').includes('..')) {
		throw new Error('目录必须是项目内的相对路径');
	}
	if (raw !== 'Assets' && !raw.startsWith('Assets/')) {
		throw new Error('目录必须位于 Assets 下');
	}
	return raw;
}

function getSelectedDir(): string {
	const dir = getBrowserInstance()?.body?.getDirName?.() ?? '';
	return typeof dir === 'string' && dir.startsWith('Assets') ? dir : '';
}

function nextGuid(): string {
	let guid = GUID.generate64bit();
	while (Data.manifest?.guidMap?.[guid]) guid = GUID.generate64bit();
	return guid;
}

function uniquePath(dir: string, name: string, guid: string, ext: string): string {
	const base = `${dir}/${name}.${guid}${ext}`;
	if (!FS.existsSync(absolutePath(base))) return base;
	for (let index = 2; index < 100; index++) {
		const candidate = `${dir}/${name} ${index}.${guid}${ext}`;
		if (!FS.existsSync(absolutePath(candidate))) return candidate;
	}
	throw new Error('同名文件过多');
}

async function refreshDirectory(): Promise<void> {
	let pending = Directory.update?.();
	if (!pending) {
		await new Promise((resolve) => setTimeout(resolve, 60));
		pending = Directory.update?.();
	}
	if (pending) await pending;
}

async function waitForFile(path: string, attempt = 0): Promise<FileItem> {
	const file = Directory.getFile?.(path);
	if (file) {
		if (file.promise) await file.promise;
		return file;
	}
	if (attempt >= 6) throw new Error(`新建文件未出现在目录中：${path}`);
	await new Promise((resolve) => setTimeout(resolve, 60));
	await refreshDirectory();
	return waitForFile(path, attempt + 1);
}

function assertCompatible(current: unknown, next: unknown, key: string): void {
	if (current === null || current === undefined) return;
	if (Array.isArray(current)) {
		if (!Array.isArray(next)) throw new Error(`字段 ${key} 需要数组`);
		return;
	}
	if (typeof current === 'object') {
		if (!isRecord(next)) throw new Error(`字段 ${key} 需要对象`);
		return;
	}
	switch (typeof current) {
		case 'number':
			if (typeof next !== 'number' || !Number.isFinite(next)) {
				throw new Error(`字段 ${key} 需要数字`);
			}
			return;
		case 'string':
			if (typeof next !== 'string') throw new Error(`字段 ${key} 需要字符串`);
			return;
		case 'boolean':
			if (typeof next !== 'boolean') throw new Error(`字段 ${key} 需要布尔值`);
			return;
		default:
			return;
	}
}

function applyFields(
	data: Record<string, unknown>,
	fields: Record<string, unknown> | undefined
): string[] {
	if (!fields) return [];
	const changed: string[] = [];
	for (const [key, value] of Object.entries(fields)) {
		if (key === 'guid') throw new Error('不能修改 guid');
		if (key === 'name') throw new Error('名称修改请使用 entity.rename');
		if (key === 'commands') {
			throw new Error('事件指令请使用 yami-commands 提案，不能直接改 commands');
		}
		if (!(key in data)) throw new Error(`字段不存在：${key}`);
		assertCompatible(data[key], value, key);
		if (key === 'clip') {
			if (!Array.isArray(value) || value.some((item) => typeof item !== 'number')) {
				throw new Error('字段 clip 需要数字数组');
			}
		}
		data[key] = value;
		changed.push(key);
	}
	return changed;
}

interface AttributeNode {
	id?: string;
	key?: string;
	type?: string;
	name?: string;
	class?: string;
	children?: AttributeNode[];
}

function attributeDefs(group: string): Map<string, AttributeNode> {
	const attribute = Data.attribute as unknown as
		| { settings?: Record<string, string>; keys?: AttributeNode[] }
		| null
		| undefined;
	const groupId = attribute?.settings?.[group];
	const out = new Map<string, AttributeNode>();
	if (!groupId || !Array.isArray(attribute?.keys)) return out;
	const find = (nodes: AttributeNode[], id: string): AttributeNode | null => {
		for (const node of nodes) {
			if (node.id === id) return node;
			if (Array.isArray(node.children)) {
				const found = find(node.children, id);
				if (found) return found;
			}
		}
		return null;
	};
	const folder = find(attribute.keys, groupId);
	if (!folder) return out;
	const walk = (nodes: AttributeNode[]): void => {
		for (const node of nodes) {
			if (Array.isArray(node.children) && node.children.length > 0) {
				walk(node.children);
				continue;
			}
			if (typeof node.id === 'string' && node.id) out.set(node.id, node);
		}
	};
	walk(folder.children ?? []);
	return out;
}

function assertAttributeValue(def: AttributeNode, value: unknown, key: string): void {
	switch (def.type) {
		case 'number':
			if (typeof value !== 'number' || !Number.isFinite(value)) {
				throw new Error(`属性 ${key} 需要数字`);
			}
			return;
		case 'boolean':
			if (typeof value !== 'boolean') throw new Error(`属性 ${key} 需要布尔值`);
			return;
		case 'string':
		case 'enum':
			if (typeof value !== 'string') throw new Error(`属性 ${key} 需要字符串`);
			return;
		default:
			return;
	}
}

function applyAttributes(
	data: Record<string, unknown>,
	type: ProjectEntityType,
	attributes: ProjectAttributeValue[] | undefined
): string[] {
	if (attributes === undefined) return [];
	const group = ENTITY_SPECS[type].attributeGroup;
	if (!group) throw new Error(`${type} 没有对象属性`);
	const defs = attributeDefs(group);
	if (defs.size === 0) throw new Error('项目中还没有可用的对象属性定义');
	const entries: ProjectAttributeValue[] = [];
	for (const item of attributes) {
		const def = defs.get(item.key);
		if (!def) throw new Error(`未知的对象属性：${item.key}`);
		assertAttributeValue(def, item.value, item.key);
		entries.push({ key: item.key, value: item.value });
	}
	data.attributes = entries;
	return ['attributes'];
}

export async function createEntity(op: ProjectCreateOp): Promise<{ id: string; path: string }> {
	const spec = ENTITY_SPECS[op.type];
	const name = sanitizeName(op.name);
	if (!name) throw new Error('名称不能为空');
	const dir = normalizeDir(op.dir);
	const data = defaultData(op.type);
	applyFields(data, op.fields);
	applyAttributes(data, op.type, op.attributes);
	const guid = nextGuid();
	const path = uniquePath(dir, name, guid, spec.ext);
	await FSP.mkdir(absolutePath(dir), { recursive: true });
	await FSP.writeFile(absolutePath(path), JSON.stringify(data, null, 2));
	await refreshDirectory();
	const file = await waitForFile(path);
	const meta = file.meta;
	if (!meta) throw new Error('新建文件未注册到清单');
	return { id: meta.guid, path };
}

export async function updateEntity(
	op: ProjectUpdateOp
): Promise<{ id: string; changed: string[] }> {
	const meta = findEntityMeta(op.type, op.id);
	if (!meta) throw new Error(`找不到 ${op.type}：${op.id}`);
	const data = await ensureEntityData(op.type, meta);
	const changed = applyFields(data, op.patch);
	changed.push(...applyAttributes(data, op.type, op.attributes));
	if (changed.length === 0) throw new Error('没有需要修改的字段');
	File.planToSave!(meta);
	return { id: meta.guid, changed };
}

export async function renameEntity(op: ProjectRenameOp): Promise<string> {
	const meta = findEntityMeta(op.type, op.id);
	if (!meta) throw new Error(`找不到 ${op.type}：${op.id}`);
	const name = sanitizeName(op.name);
	if (!name) throw new Error('名称不能为空');
	const index = meta.path.lastIndexOf('/');
	const dir = index === -1 ? '' : meta.path.slice(0, index);
	const spec = ENTITY_SPECS[op.type];
	const next = `${dir}/${name}.${meta.guid}${spec.ext}`;
	if (next === meta.path) return meta.path;
	if (FS.existsSync(absolutePath(next))) throw new Error('同名文件已存在');
	await FSP.rename(absolutePath(meta.path), absolutePath(next));
	await refreshDirectory();
	return next;
}

export async function deleteEntity(op: ProjectDeleteOp): Promise<string> {
	const meta = findEntityMeta(op.type, op.id);
	if (!meta) throw new Error(`找不到 ${op.type}：${op.id}`);
	const file = meta.file;
	if (!file || !Directory.deleteFiles) throw new Error('文件系统未就绪');
	await Directory.deleteFiles([file]);
	await refreshDirectory();
	return meta.path;
}
