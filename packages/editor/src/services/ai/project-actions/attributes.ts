import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { GUID } from '@app/services/file-system/guid.ts';
import { emitCustom } from '@app/events/custom-events';
import type {
	ProjectAttributeCreateOp,
	ProjectAttributeDeleteOp,
	ProjectAttributeType,
	ProjectAttributeUpdateOp
} from './types.ts';

interface AttributeNode {
	id?: string;
	key?: string;
	type?: string;
	name?: string;
	enum?: string;
	note?: string;
	class?: string;
	children?: AttributeNode[];
	[k: string]: unknown;
}

interface AttributeStoreShape {
	settings?: Record<string, string>;
	keys?: AttributeNode[];
}

const store = (): AttributeStoreShape | null =>
	(Data.attribute as unknown as AttributeStoreShape | null) ?? null;

const settingsOf = (): Record<string, string> => store()?.settings ?? {};

const rootsOf = (): AttributeNode[] => {
	const keys = store()?.keys;
	return Array.isArray(keys) ? keys : [];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

const isFolder = (node: AttributeNode): boolean =>
	node.class === 'folder' || Array.isArray(node.children);

const findNode = (
	nodes: AttributeNode[],
	id: string
): { node: AttributeNode; siblings: AttributeNode[]; parent: AttributeNode | null } | null => {
	for (const node of nodes) {
		if (node.id === id) return { node, siblings: nodes, parent: null };
		if (Array.isArray(node.children)) {
			const found = findNode(node.children, id);
			if (found) {
				if (!found.parent) found.parent = node;
				return found;
			}
		}
	}
	return null;
};

const groupFolder = (group: string): AttributeNode | null => {
	const folderId = settingsOf()[group];
	if (!folderId) return null;
	const found = findNode(rootsOf(), folderId);
	return found?.node ?? null;
};

const groupLeaves = (group: string): AttributeNode[] => {
	const folder = groupFolder(group);
	const leaves: AttributeNode[] = [];
	const walk = (nodes: AttributeNode[]): void => {
		for (const node of nodes) {
			if (isFolder(node)) walk(node.children ?? []);
			else leaves.push(node);
		}
	};
	walk(folder?.children ?? []);
	return leaves;
};

const findAttribute = (
	id: string
): { node: AttributeNode; siblings: AttributeNode[]; group: string } | null => {
	for (const [group, folderId] of Object.entries(settingsOf())) {
		const folder = findNode(rootsOf(), folderId);
		if (!folder || !Array.isArray(folder.node.children)) continue;
		const found = findAttributeIn(folder.node.children, id);
		if (found) return { node: found.node, siblings: found.siblings, group };
	}
	return null;
};

const findAttributeIn = (
	nodes: AttributeNode[],
	id: string
): { node: AttributeNode; siblings: AttributeNode[] } | null => {
	for (const node of nodes) {
		if (node.id === id && !isFolder(node)) return { node, siblings: nodes };
		if (Array.isArray(node.children)) {
			const found = findAttributeIn(node.children, id);
			if (found) return found;
		}
	}
	return null;
};

const usedIds = (): Set<string> => {
	const ids = new Set<string>();
	const walk = (nodes: AttributeNode[]): void => {
		for (const node of nodes) {
			if (typeof node.id === 'string') ids.add(node.id);
			if (Array.isArray(node.children)) walk(node.children);
		}
	};
	walk(rootsOf());
	return ids;
};

const nextAttributeId = (): string => {
	const ids = usedIds();
	let id = GUID.generate64bit();
	while (ids.has(id)) id = GUID.generate64bit();
	return id;
};

const markDirty = (): void => {
	const meta = Data.manifest?.project?.attribute;
	if (meta) File.planToSave!(meta);
	Data.createAttributeContext!();
	emitCustom('datachange', { key: 'attribute' });
};

const allowedUpdateKeys = ['name', 'key', 'type', 'enum', 'note'] as const;

const isAttributeType = (value: unknown): value is ProjectAttributeType =>
	value === 'boolean' || value === 'number' || value === 'string' || value === 'enum';

const assertValue = (type: string, value: unknown, key: string): void => {
	switch (type) {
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
};

const collectReferences = (id: string): string[] => {
	const references: string[] = [];
	const seen = new Set<string>();
	const add = (where: string): void => {
		if (seen.has(where) || references.length >= 5) return;
		seen.add(where);
		references.push(where);
	};
	const collectValues = (data: Record<string, unknown>, where: string): void => {
		const attributes = data.attributes;
		if (Array.isArray(attributes)) {
			for (const item of attributes) {
				if (isRecord(item) && item.key === id) add(where);
			}
		}
		const events = data.events;
		if (Array.isArray(events)) {
			for (const event of events) {
				if (isRecord(event)) collectCommands(event.commands, `${where} 的事件`);
			}
		}
		collectCommands(data.commands, where);
	};
	const collectCommands = (commands: unknown, where: string): void => {
		const stack: unknown[] = [commands];
		let visited = 0;
		while (stack.length > 0 && visited < 5000) {
			const current = stack.pop();
			visited++;
			if (Array.isArray(current)) {
				stack.push(...current);
				continue;
			}
			if (!isRecord(current)) continue;
			if (current.key === id && current.type === 'actor') add(where);
			for (const value of Object.values(current)) {
				if (typeof value === 'object' && value !== null) stack.push(value);
			}
		}
	};
	const collectTree = (nodes: unknown, where: string): void => {
		if (!Array.isArray(nodes)) return;
		for (const node of nodes) {
			if (!isRecord(node)) continue;
			const label =
				typeof node.name === 'string'
					? node.name
					: typeof node.presetId === 'string'
						? node.presetId
						: '';
			collectValues(node, `${where}/${label}`);
			if (Array.isArray(node.children)) collectTree(node.children, where);
		}
	};
	const entityMaps: Array<[string, string]> = [
		['actors', '角色'],
		['skills', '技能'],
		['items', '物品'],
		['equipments', '装备'],
		['states', '状态'],
		['triggers', '触发器'],
		['events', '事件']
	];
	for (const [mapName, groupLabel] of entityMaps) {
		const map = (Data as unknown as Record<string, Record<string, Record<string, unknown>>>)[
			mapName
		];
		if (!map) continue;
		for (const [guid, data] of Object.entries(map)) {
			const name =
				typeof data?.name === 'string'
					? data.name
					: typeof data?.path === 'string'
						? data.path
						: guid;
			collectValues(data, `${groupLabel} ${name}`);
		}
	}
	for (const [sceneId, data] of Object.entries(Data.scenes ?? {})) {
		if (isRecord(data)) {
			collectValues(data, `场景 ${sceneId}`);
			collectTree(data.objects, `场景 ${sceneId}`);
		}
	}
	for (const [uiId, data] of Object.entries(Data.ui ?? {})) {
		if (isRecord(data)) {
			collectValues(data, `界面 ${uiId}`);
			collectTree(data.nodes, `界面 ${uiId}`);
		}
	}
	const scenePresets = Data.scenePresets as unknown as
		| Record<string, { sceneId: string; data: Record<string, unknown> }>
		| null
		| undefined;
	for (const preset of Object.values(scenePresets ?? {})) {
		if (preset && isRecord(preset.data)) {
			collectValues(preset.data, `场景 ${preset.sceneId}`);
			collectTree(preset.data.children, `场景 ${preset.sceneId}`);
		}
	}
	const uiPresets = Data.uiPresets as unknown as
		| Record<string, { uiId: string; data: Record<string, unknown> }>
		| null
		| undefined;
	for (const preset of Object.values(uiPresets ?? {})) {
		if (preset && isRecord(preset.data)) {
			collectValues(preset.data, `界面 ${preset.uiId}`);
			collectTree(preset.data.children, `界面 ${preset.uiId}`);
		}
	}
	return references;
};

export function createAttribute(op: ProjectAttributeCreateOp): { id: string } {
	const folder = groupFolder(op.group);
	if (!folder) throw new Error(`未知的对象属性分组：${op.group}`);
	const leaves = groupLeaves(op.group);
	if (leaves.some((item) => item.key === op.key)) {
		throw new Error(`属性 key 已存在：${op.key}`);
	}
	let target = folder;
	if (op.folder) {
		let child = (folder.children ?? []).find(
			(node) => isFolder(node) && node.name === op.folder
		);
		if (!child) {
			child = {
				class: 'folder',
				id: nextAttributeId(),
				name: op.folder,
				expanded: false,
				children: []
			};
			folder.children = folder.children ?? [];
			folder.children.push(child);
		}
		target = child;
	}
	const node: AttributeNode = {
		id: nextAttributeId(),
		key: op.key,
		type: op.type,
		name: op.name,
		enum: op.type === 'enum' ? (op.enum ?? '') : '',
		note: op.note ?? ''
	};
	if (op.type === 'enum' && !op.enum) {
		throw new Error('枚举属性需要 enum');
	}
	target.children = target.children ?? [];
	target.children.push(node);
	markDirty();
	return { id: node.id! };
}

export function updateAttribute(op: ProjectAttributeUpdateOp): { id: string; changed: string[] } {
	const found = findAttribute(op.id);
	if (!found) throw new Error(`找不到对象属性：${op.id}`);
	const patch = op.patch;
	for (const key of Object.keys(patch)) {
		if (!(allowedUpdateKeys as readonly string[]).includes(key)) {
			throw new Error(`属性字段不允许修改：${key}`);
		}
	}
	if (patch.type !== undefined && !isAttributeType(patch.type)) {
		throw new Error('属性类型不合法');
	}
	if (patch.key !== undefined) {
		if (typeof patch.key !== 'string' || !patch.key.trim()) {
			throw new Error('属性 key 不能为空');
		}
		const siblings = groupLeaves(found.group).filter((item) => item.id !== op.id);
		if (siblings.some((item) => item.key === patch.key)) {
			throw new Error(`属性 key 已存在：${String(patch.key)}`);
		}
	}
	const nextType =
		patch.type !== undefined ? (patch.type as string) : (found.node.type ?? 'number');
	if (patch.type !== undefined) {
		for (const where of collectReferences(op.id)) {
			throw new Error(`属性仍被引用，不能改类型：${where}`);
		}
	}
	if (patch.name !== undefined && (typeof patch.name !== 'string' || !patch.name.trim())) {
		throw new Error('属性名称不能为空');
	}
	const changed: string[] = [];
	for (const [key, value] of Object.entries(patch)) {
		if (key === 'type') {
			found.node.type = value as string;
		} else if (key === 'enum') {
			found.node.enum = typeof value === 'string' ? value : '';
		} else if (key === 'note') {
			found.node.note = typeof value === 'string' ? value : '';
		} else if (key === 'name') {
			found.node.name = value as string;
		} else if (key === 'key') {
			found.node.key = value as string;
		}
		changed.push(key);
	}
	if (nextType !== 'enum') found.node.enum = '';
	markDirty();
	return { id: found.node.id!, changed };
}

export function deleteAttribute(op: ProjectAttributeDeleteOp): { id: string } {
	const found = findAttribute(op.id);
	if (!found) throw new Error(`找不到对象属性：${op.id}`);
	const references = collectReferences(op.id);
	if (references.length > 0) {
		throw new Error(`属性仍被引用，不能删除：${references.join('；')}`);
	}
	const index = found.siblings.indexOf(found.node);
	if (index === -1) throw new Error('属性节点不在列表中');
	found.siblings.splice(index, 1);
	markDirty();
	return { id: op.id };
}

export function attributeName(id: string): string {
	const found = findAttribute(id);
	return found?.node.name ?? id;
}

export function findAttributeById(id: string): { node: AttributeNode; group: string } | null {
	const found = findAttribute(id);
	return found ? { node: found.node, group: found.group } : null;
}

export function attributeValueAllowed(type: string, value: unknown, key: string): boolean {
	try {
		assertValue(type, value, key);
		return true;
	} catch {
		return false;
	}
}
