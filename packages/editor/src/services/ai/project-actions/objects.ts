import { Data } from '@app/data/data-object.ts';
import { Directory } from '@app/file/directory-object.ts';
import type { FileItem } from '@app/services/file-system/file-item.ts';
import { emitCustom } from '@app/events/custom-events';
import { Scene } from '@app/scene/scene-window.ts';
import { UI } from '@app/engine/ui/ui-singleton.ts';
import { UIEngine } from '@app/engine/ui/ui-engine.ts';
import { Title } from '@app/title/title-bar.ts';
import { History } from '@app/tools/history.ts';
import { getInspectorStore } from '@app/stores/inspector';
import { getSceneStore } from '@app/stores/scene';
import { getUIStore } from '@app/stores/ui';
import type {
	ProjectAssetType,
	ProjectObjectCreateOp,
	ProjectObjectDeleteOp,
	ProjectObjectUpdateOp
} from './types.ts';

interface SceneNode {
	class: string;
	name?: string;
	presetId?: string;
	children?: SceneNode[];
	[k: string]: unknown;
}

interface Changes {
	path: string;
	oldValue: unknown;
	newValue: unknown;
}

interface AiObjectHistoryData {
	type: 'ai-object-change';
	assetType: ProjectAssetType;
	assetId: string;
	target: Record<string, unknown>;
	changes: Changes[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

const waitUntil = (check: () => boolean, timeoutMs = 5000): Promise<void> =>
	new Promise((resolve, reject) => {
		const started = Date.now();
		const tick = (): void => {
			if (check()) {
				resolve();
				return;
			}
			if (Date.now() - started > timeoutMs) {
				reject(new Error('打开资产超时'));
				return;
			}
			setTimeout(tick, 100);
		};
		tick();
	});

const sceneMeta = (assetId: string): FileItem | null => {
	const meta = Data.manifest?.guidMap?.[assetId];
	if (!meta) return null;
	const file = meta.file ?? Directory.getFile?.(meta.path) ?? null;
	return file?.type === 'scene' ? file : null;
};

const uiMeta = (assetId: string): FileItem | null => {
	const meta = Data.manifest?.guidMap?.[assetId];
	if (!meta) return null;
	const file = meta.file ?? Directory.getFile?.(meta.path) ?? null;
	return file?.type === 'ui' ? file : null;
};

async function ensureSceneOpen(assetId: string): Promise<void> {
	if (Scene.meta?.guid === assetId && getSceneStore().state === 'open') return;
	const file = sceneMeta(assetId);
	if (!file) throw new Error(`找不到场景：${assetId}`);
	if (!Title.openTab) throw new Error('标签页系统未就绪');
	Title.openTab(file);
	await waitUntil(() => Scene.meta?.guid === assetId && getSceneStore().state === 'open', 8000);
}

async function ensureUiOpen(assetId: string): Promise<void> {
	if (UI.meta?.guid === assetId && getUIStore().state === 'open') return;
	const file = uiMeta(assetId);
	if (!file) throw new Error(`找不到界面：${assetId}`);
	if (!Title.openTab) throw new Error('标签页系统未就绪');
	Title.openTab(file);
	await waitUntil(() => UI.meta?.guid === assetId && getUIStore().state === 'open', 8000);
}

const sceneNodes = (): SceneNode[] => (Scene.objects as SceneNode[] | null) ?? [];

const uiNodes = (): SceneNode[] => (UI.nodes as SceneNode[] | null) ?? [];

const resolveSceneNode = (presetId: string): SceneNode | null =>
	(Data.scenePresets?.[presetId]?.data as SceneNode | undefined) ?? null;

const resolveUiNode = (presetId: string): SceneNode | null =>
	(Data.uiPresets?.[presetId]?.data as SceneNode | undefined) ?? null;

const uniqueName = (nodes: SceneNode[], base: string): string => {
	const names = new Set(nodes.map((node) => node.name).filter(Boolean));
	if (!names.has(base)) return base;
	for (let index = 2; index < 1000; index++) {
		const candidate = `${base} ${index}`;
		if (!names.has(candidate)) return candidate;
	}
	return `${base} ${Date.now()}`;
};

const assertCompatible = (current: unknown, next: unknown, path: string): void => {
	if (current === null || current === undefined) return;
	if (Array.isArray(current)) {
		if (!Array.isArray(next)) throw new Error(`字段 ${path} 需要数组`);
		return;
	}
	if (typeof current === 'object') {
		if (!isRecord(next)) throw new Error(`字段 ${path} 需要对象`);
		return;
	}
	switch (typeof current) {
		case 'number':
			if (typeof next !== 'number' || !Number.isFinite(next)) {
				throw new Error(`字段 ${path} 需要数字`);
			}
			return;
		case 'string':
			if (typeof next !== 'string') throw new Error(`字段 ${path} 需要字符串`);
			return;
		case 'boolean':
			if (typeof next !== 'boolean') throw new Error(`字段 ${path} 需要布尔值`);
			return;
		default:
			return;
	}
};

const forbiddenKeys = new Set([
	'__proto__',
	'prototype',
	'constructor',
	'presetId',
	'class',
	'children'
]);

const validatePath = (target: Record<string, unknown>, path: string): string[] => {
	const parts = path.split('.');
	if (parts.some((part) => forbiddenKeys.has(part) || part === '')) {
		throw new Error(`字段路径不合法：${path}`);
	}
	let node: unknown = target;
	for (const part of parts) {
		if (!isRecord(node) || !(part in node)) {
			throw new Error(`字段不存在：${path}`);
		}
		node = node[part];
	}
	return parts;
};

const readPath = (target: Record<string, unknown>, parts: string[]): unknown => {
	let node: unknown = target;
	for (const part of parts) node = (node as Record<string, unknown>)[part];
	return node;
};

const writePath = (target: Record<string, unknown>, parts: string[], value: unknown): void => {
	let node: Record<string, unknown> = target;
	for (let index = 0; index < parts.length - 1; index++) {
		node = node[parts[index]] as Record<string, unknown>;
	}
	node[parts[parts.length - 1]] = value;
};

const applyPatch = (target: Record<string, unknown>, patch: Record<string, unknown>): Changes[] => {
	const changes: Changes[] = [];
	for (const [path, value] of Object.entries(patch)) {
		const parts = validatePath(target, path);
		const oldValue = readPath(target, parts);
		assertCompatible(oldValue, value, path);
		changes.push({ path, oldValue, newValue: value });
	}
	for (const change of changes) {
		writePath(target, change.path.split('.'), change.newValue);
	}
	return changes;
};

function refreshScene(assetId: string, target: Record<string, unknown>): void {
	if (Scene.meta?.guid !== assetId) return;
	Scene.planToSave!();
	Scene.list.update?.();
	Scene.updateTargetInfo!();
	Scene.updateTargetEditor!();
	Scene.requestRendering!();
	if (Scene.target === target) getInspectorStore().refresh();
}

function refreshUi(assetId: string, target: Record<string, unknown>): void {
	if (UI.meta?.guid !== assetId) return;
	UI.planToSave!();
	UI.list.update();
	UI.updateElement!(target as never);
	UIEngine.requestRendering!.call(UI);
	if (UI.target === target) getInspectorStore().refresh();
}

const refresh = (
	assetType: ProjectAssetType,
	assetId: string,
	target: Record<string, unknown>
): void => {
	if (assetType === 'scene') refreshScene(assetId, target);
	else refreshUi(assetId, target);
};

interface ObjectHistoryData {
	type: 'ai-object-create' | 'ai-object-delete';
	assetType: ProjectAssetType;
	assetId: string;
	node: SceneNode;
	parent: SceneNode | null;
	siblings: SceneNode[];
	index: number;
}

const registerNode = (assetType: ProjectAssetType, node: SceneNode): void => {
	if (assetType === 'scene') Scene.registerPreset!(node as never);
	else UI.registerPreset!(node as never);
};

const unregisterNode = (assetType: ProjectAssetType, node: SceneNode): void => {
	if (assetType === 'scene') Scene.unregisterPreset!(node as never);
	else UI.unregisterPreset!(node as never);
};

const loadNode = (assetType: ProjectAssetType, node: SceneNode): void => {
	if (assetType === 'scene') {
		Scene.loadObjects?.();
		if (node.class !== 'folder') Scene.loadObjectContext?.(node as never);
		Scene.requestRendering?.();
		return;
	}
	UI.loadElement?.(node as never);
	UI.updateElement?.(node as never);
	UIEngine.requestRendering?.call(UI);
};

const destroyNode = (assetType: ProjectAssetType, node: SceneNode): void => {
	if (assetType === 'scene') {
		Scene.loadObjects?.();
		Scene.destroyObjectContext?.(node as never);
		Scene.updateTarget?.();
		Scene.requestRendering?.();
		return;
	}
	UI.deleteElement?.(node as never);
	UI.updateHover?.();
	UI.updateTarget?.();
	UI.list.update?.();
	UIEngine.requestRendering?.call(UI);
};

const clearTarget = (assetType: ProjectAssetType, node: SceneNode): void => {
	if (assetType === 'scene') {
		if (Scene.target === node) Scene.setTarget?.(null);
	} else if (UI.target === node) {
		UI.setTarget?.(null);
	}
};

const updateList = (assetType: ProjectAssetType): void => {
	if (assetType === 'scene') Scene.list.update?.();
	else UI.list.update?.();
};

const insertNode = (
	node: SceneNode,
	parent: SceneNode | null,
	siblings: SceneNode[],
	index: number
): void => {
	if (!siblings.includes(node)) {
		siblings.splice(Math.min(Math.max(index, 0), siblings.length), 0, node);
	}
	node.parent = parent;
};

const removeNode = (node: SceneNode, siblings: SceneNode[]): void => {
	const index = siblings.indexOf(node);
	if (index !== -1) siblings.splice(index, 1);
};

History.processors['ai-object-create'] = (operation: string, data: unknown) => {
	const record = data as ObjectHistoryData;
	if (operation === 'undo') {
		clearTarget(record.assetType, record.node);
		removeNode(record.node, record.siblings);
		unregisterNode(record.assetType, record.node);
		updateList(record.assetType);
		destroyNode(record.assetType, record.node);
		return;
	}
	insertNode(record.node, record.parent, record.siblings, record.index);
	registerNode(record.assetType, record.node);
	loadNode(record.assetType, record.node);
	updateList(record.assetType);
	if (record.assetType === 'scene') Scene.requestRendering?.();
};

History.processors['ai-object-delete'] = (operation: string, data: unknown) => {
	const record = data as ObjectHistoryData;
	if (operation === 'undo') {
		insertNode(record.node, record.parent, record.siblings, record.index);
		registerNode(record.assetType, record.node);
		loadNode(record.assetType, record.node);
		updateList(record.assetType);
		if (record.assetType === 'scene') Scene.requestRendering?.();
		return;
	}
	clearTarget(record.assetType, record.node);
	removeNode(record.node, record.siblings);
	unregisterNode(record.assetType, record.node);
	updateList(record.assetType);
	destroyNode(record.assetType, record.node);
};

History.processors['ai-object-change'] = (operation: string, data: unknown) => {
	const record = data as AiObjectHistoryData;
	for (const change of record.changes) {
		writePath(
			record.target,
			change.path.split('.'),
			operation === 'undo' ? change.oldValue : change.newValue
		);
	}
	refresh(record.assetType, record.assetId, record.target);
};

const sceneInspectorKey = (className: string): string | null => {
	const map = Scene.inspectorTypeMap as Record<string, string> | null | undefined;
	return map?.[className] ?? null;
};

const uiInspectorKey = (className: string): string | null => {
	const map = UI.inspectorTypeMap as Record<string, string> | null | undefined;
	return map?.[className] ?? null;
};

const createNode = (assetType: ProjectAssetType, className: string): SceneNode => {
	if (className === 'folder') throw new Error('暂不支持通过 AI 创建文件夹');
	if (assetType === 'scene' && className === 'tilemap') {
		const editor = getInspectorStore().getEditor('sceneTilemap') as {
			create?: (width: number, height: number) => unknown;
		} | null;
		const created = editor?.create?.(Scene.width ?? 0, Scene.height ?? 0);
		if (!isRecord(created)) throw new Error('无法创建瓦片地图');
		return created as SceneNode;
	}
	const key = assetType === 'scene' ? sceneInspectorKey(className) : uiInspectorKey(className);
	if (!key) throw new Error(`不支持的对象类型：${className}`);
	const created = getInspectorStore().create(key);
	if (!isRecord(created)) throw new Error(`无法创建对象：${className}`);
	return created as SceneNode;
};

const findNodeByName = (nodes: SceneNode[], name: string): SceneNode | null => {
	for (const node of nodes) {
		if (node.name === name) return node;
		if (Array.isArray(node.children)) {
			const found = findNodeByName(node.children, name);
			if (found) return found;
		}
	}
	return null;
};

const resolveParent = (
	assetType: ProjectAssetType,
	node: SceneNode,
	parentPresetId: string | undefined,
	parentName: string | undefined
): SceneNode | null => {
	if (parentName) {
		const found =
			assetType === 'scene'
				? findNodeByName(sceneNodes(), parentName)
				: findNodeByName(uiNodes(), parentName);
		if (!found) throw new Error(`找不到父对象：${parentName}`);
		if (assetType === 'scene' && found.class !== 'folder') {
			throw new Error('场景父对象必须是文件夹');
		}
		return found;
	}
	if (parentPresetId) {
		const parent =
			assetType === 'scene'
				? resolveSceneNode(parentPresetId)
				: resolveUiNode(parentPresetId);
		if (!parent) throw new Error(`找不到父对象：${parentPresetId}`);
		if (parent.class !== 'folder') throw new Error('父对象必须是文件夹');
		return parent;
	}
	if (assetType !== 'scene') return null;
	const folder = Scene.getDefaultObjectFolder?.(node.class) as SceneNode | null | undefined;
	return folder ?? null;
};

export async function createObject(
	op: ProjectObjectCreateOp
): Promise<{ presetId: string; path: string }> {
	if (op.assetType === 'scene') await ensureSceneOpen(op.assetId);
	else await ensureUiOpen(op.assetId);
	const node = createNode(op.assetType, op.class);
	const parent = resolveParent(op.assetType, node, op.parentPresetId, op.parentName);
	node.name = uniqueName(
		parent?.children ?? (op.assetType === 'scene' ? sceneNodes() : uiNodes()),
		op.name ?? String(node.name ?? op.class)
	);
	if (op.assetType === 'scene') {
		node.x = op.x ?? 0.5;
		node.y = op.y ?? 0.5;
	} else {
		const transform = isRecord(node.transform) ? node.transform : (node.transform = {});
		transform.x = op.x ?? 0;
		transform.y = op.y ?? 0;
	}
	if (op.fields) applyPatch(node as Record<string, unknown>, op.fields);
	const list = (op.assetType === 'scene' ? Scene.list : UI.list) as {
		recordEventEnabled?: boolean;
	};
	const recordEnabled = list.recordEventEnabled;
	list.recordEventEnabled = false;
	try {
		if (op.assetType === 'scene') {
			Scene.list.addNodeTo(node as never, parent as never);
		} else {
			UI.list.addNodeTo(node as never, parent as never);
		}
	} finally {
		list.recordEventEnabled = recordEnabled;
	}
	if (op.assetType === 'scene' && !Data.scenePresets?.[node.presetId!]) {
		Scene.registerPreset!(node as never);
	}
	if (op.assetType === 'ui' && !Data.uiPresets?.[node.presetId!]) {
		UI.registerPreset!(node as never);
	}
	const siblings = parent?.children ?? (op.assetType === 'scene' ? sceneNodes() : uiNodes());
	const index = siblings.indexOf(node);
	if (op.assetType === 'scene') {
		Scene.loadObjects!();
		Scene.loadObjectContext!(node as never);
		Scene.requestRendering!();
	} else {
		UI.loadElement!(node as never);
		UI.updateElement!(node as never);
		UIEngine.requestRendering!.call(UI);
	}
	const history = op.assetType === 'scene' ? Scene.history : UI.history;
	history?.save({
		type: 'ai-object-create',
		assetType: op.assetType,
		assetId: op.assetId,
		node,
		parent,
		siblings,
		index
	});
	emitCustom('datachange', { key: op.assetType === 'scene' ? 'scenes' : 'ui' });
	return { presetId: node.presetId ?? '', path: op.assetId };
}

export async function updateObject(
	op: ProjectObjectUpdateOp
): Promise<{ presetId: string; changed: string[] }> {
	if (op.assetType === 'scene') await ensureSceneOpen(op.assetId);
	else await ensureUiOpen(op.assetId);
	const node =
		op.assetType === 'scene' ? resolveSceneNode(op.presetId) : resolveUiNode(op.presetId);
	if (!node) throw new Error(`找不到对象：${op.presetId}`);
	if (op.assetType === 'scene' && Data.scenePresets?.[op.presetId]?.sceneId !== op.assetId) {
		throw new Error('对象不属于该场景');
	}
	if (op.assetType === 'ui' && Data.uiPresets?.[op.presetId]?.uiId !== op.assetId) {
		throw new Error('对象不属于该界面');
	}
	const target = node as Record<string, unknown>;
	const changes: Changes[] = [];
	const history = op.assetType === 'scene' ? Scene.history : UI.history;
	for (const [path, value] of Object.entries(op.patch)) {
		const parts = validatePath(target, path);
		const oldValue = readPath(target, parts);
		assertCompatible(oldValue, value, path);
		changes.push({ path, oldValue, newValue: value });
	}
	if (changes.length === 0) throw new Error('没有需要修改的字段');
	history?.save({
		type: 'ai-object-change',
		assetType: op.assetType,
		assetId: op.assetId,
		target,
		changes
	});
	for (const change of changes) {
		writePath(target, change.path.split('.'), change.newValue);
	}
	refresh(op.assetType, op.assetId, target);
	emitCustom('datachange', { key: op.assetType === 'scene' ? 'scenes' : 'ui' });
	return { presetId: op.presetId, changed: changes.map((change) => change.path) };
}

export async function deleteObject(op: ProjectObjectDeleteOp): Promise<{ presetId: string }> {
	if (op.assetType === 'scene') await ensureSceneOpen(op.assetId);
	else await ensureUiOpen(op.assetId);
	const node =
		op.assetType === 'scene' ? resolveSceneNode(op.presetId) : resolveUiNode(op.presetId);
	if (!node) throw new Error(`找不到对象：${op.presetId}`);
	if (op.assetType === 'scene' && Data.scenePresets?.[op.presetId]?.sceneId !== op.assetId) {
		throw new Error('对象不属于该场景');
	}
	if (op.assetType === 'ui' && Data.uiPresets?.[op.presetId]?.uiId !== op.assetId) {
		throw new Error('对象不属于该界面');
	}
	const parent = (node.parent as SceneNode | null | undefined) ?? null;
	const siblings =
		parent && Array.isArray(parent.children)
			? parent.children
			: op.assetType === 'scene'
				? sceneNodes()
				: uiNodes();
	const index = siblings.indexOf(node);
	const list = (op.assetType === 'scene' ? Scene.list : UI.list) as {
		recordEventEnabled?: boolean;
	};
	const recordEnabled = list.recordEventEnabled;
	list.recordEventEnabled = false;
	try {
		if (op.assetType === 'scene') Scene.list.deleteNode!(node as never);
		else UI.list.deleteNode!(node as never);
	} finally {
		list.recordEventEnabled = recordEnabled;
	}
	unregisterNode(op.assetType, node);
	updateList(op.assetType);
	destroyNode(op.assetType, node);
	const history = op.assetType === 'scene' ? Scene.history : UI.history;
	history?.save({
		type: 'ai-object-delete',
		assetType: op.assetType,
		assetId: op.assetId,
		node,
		parent,
		siblings,
		index
	});
	emitCustom('datachange', { key: op.assetType === 'scene' ? 'scenes' : 'ui' });
	return { presetId: op.presetId };
}
