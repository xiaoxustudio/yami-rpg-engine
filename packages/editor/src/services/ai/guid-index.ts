import { Data } from '@app/data/data-object.ts';
import { commandIdForElementClass } from './command-selection.ts';

const GUID_PATTERN = /\b[0-9a-fA-F]{16}\b/g;

const DATA_MAP_KINDS: Array<[string, string]> = [
	['actors', 'actor'],
	['skills', 'skill'],
	['triggers', 'trigger'],
	['items', 'item'],
	['equipments', 'equipment'],
	['states', 'state'],
	['events', 'event'],
	['scripts', 'script'],
	['scenes', 'scene'],
	['ui', 'ui'],
	['animations', 'animation'],
	['particles', 'particle'],
	['tilesets', 'tileset']
];

interface TreeNode {
	name?: unknown;
	id?: unknown;
	presetId?: unknown;
	children?: unknown;
	class?: unknown;
}

interface PresetRecord {
	uiId?: unknown;
	sceneId?: unknown;
	data?: TreeNode;
}

interface ManifestEntry {
	path?: unknown;
}

export interface GuidEntity {
	id: string;
	found: boolean;
	kind: string;
	name: string;
	className: string;
	path: string[];
	filePath: string;
	commandId: string;
	elementReference: string;
	readProperty: string;
}

const emptyEntity = (id: string): GuidEntity => ({
	id,
	found: false,
	kind: 'unknown',
	name: '',
	className: '',
	path: [],
	filePath: '',
	commandId: '',
	elementReference: '',
	readProperty: ''
});

const READ_PROPERTIES: Record<string, string> = {
	text: 'text-content',
	textbox: 'textBox-text',
	dialogbox: 'dialogBox-content'
};

export const extractGuids = (text: string): string[] => {
	const ids = new Set<string>();
	for (const match of text.matchAll(GUID_PATTERN)) {
		ids.add(match[0].toLowerCase());
	}
	return [...ids];
};

const nameOf = (node: TreeNode | undefined): string =>
	typeof node?.name === 'string' ? node.name : '';

const classOf = (node: TreeNode | undefined): string =>
	typeof node?.class === 'string' ? node.class : '';

const findNodePath = (nodes: unknown, targetId: string, trail: string[] = []): string[] | null => {
	if (!Array.isArray(nodes)) return null;
	for (const raw of nodes as TreeNode[]) {
		const name = nameOf(raw);
		const next = name ? [...trail, name] : trail;
		if (raw?.presetId === targetId || raw?.id === targetId) return next;
		const found = findNodePath(raw?.children, targetId, next);
		if (found) return found;
	}
	return null;
};

const filePathOf = (id: string): string => {
	const entry = (Data.manifest?.guidMap as Record<string, ManifestEntry> | undefined)?.[id];
	return typeof entry?.path === 'string' ? entry.path : '';
};

const baseName = (filePath: string): string => {
	const match = /[^\\/]+$/.exec(filePath);
	return match ? match[0] : filePath;
};

const elementReferenceOf = (id: string): string =>
	JSON.stringify({ element: { type: 'by-id', presetId: id } });

const withElement = (
	entity: Omit<GuidEntity, 'found' | 'elementReference' | 'readProperty'>
): GuidEntity => ({
	...entity,
	found: true,
	elementReference: elementReferenceOf(entity.id),
	readProperty: READ_PROPERTIES[entity.className.toLowerCase()] ?? ''
});

export function resolveGuid(rawId: string): GuidEntity {
	const id = rawId.toLowerCase();
	const uiPresets = Data.uiPresets as Record<string, PresetRecord> | null | undefined;
	const uiPreset = uiPresets?.[id];
	if (uiPreset) {
		const uiId = typeof uiPreset.uiId === 'string' ? uiPreset.uiId : '';
		const className = classOf(uiPreset.data);
		const filePath = filePathOf(uiId);
		const path = findNodePath(
			(Data.ui as Record<string, { nodes?: unknown }> | null | undefined)?.[uiId]?.nodes,
			id
		);
		return withElement({
			id,
			kind: 'ui-element',
			name: nameOf(uiPreset.data) || baseName(filePath),
			className,
			path: path ?? [],
			filePath,
			commandId: commandIdForElementClass(className)
		});
	}
	const scenePresets = Data.scenePresets as Record<string, PresetRecord> | null | undefined;
	const scenePreset = scenePresets?.[id];
	if (scenePreset) {
		const sceneId = typeof scenePreset.sceneId === 'string' ? scenePreset.sceneId : '';
		const className = classOf(scenePreset.data);
		const filePath = filePathOf(sceneId);
		const path = findNodePath(
			(Data.scenes as Record<string, { nodes?: unknown }> | null | undefined)?.[sceneId]
				?.nodes,
			id
		);
		return {
			id,
			found: true,
			kind: 'scene-object',
			name: nameOf(scenePreset.data) || baseName(filePath),
			className,
			path: path ?? [],
			filePath,
			commandId: 'setObjectProperty',
			elementReference: '',
			readProperty: ''
		};
	}
	for (const [key, kind] of DATA_MAP_KINDS) {
		const map = (Data as unknown as Record<string, Record<string, TreeNode>>)[key];
		const entry = map?.[id];
		if (entry) {
			return {
				id,
				found: true,
				kind,
				name: nameOf(entry) || baseName(filePathOf(id)),
				className: classOf(entry),
				path: [],
				filePath: filePathOf(id),
				commandId: '',
				elementReference: '',
				readProperty: ''
			};
		}
	}
	const filePath = filePathOf(id);
	if (filePath) {
		return {
			id,
			found: true,
			kind: 'file',
			name: baseName(filePath),
			className: '',
			path: [],
			filePath,
			commandId: '',
			elementReference: '',
			readProperty: ''
		};
	}
	return emptyEntity(id);
}

export function resolveGuids(ids: string[]): GuidEntity[] {
	return ids.map((id) => resolveGuid(id));
}

const kindLabel = (kind: string): string => {
	switch (kind) {
		case 'ui-element':
			return 'UI 元素';
		case 'scene-object':
			return '场景对象';
		case 'actor':
			return '角色';
		case 'skill':
			return '技能';
		case 'trigger':
			return '触发器';
		case 'item':
			return '物品';
		case 'equipment':
			return '装备';
		case 'state':
			return '状态';
		case 'event':
			return '事件';
		case 'script':
			return '脚本';
		case 'scene':
			return '场景';
		case 'ui':
			return 'UI 文件';
		case 'animation':
			return '动画';
		case 'particle':
			return '粒子';
		case 'tileset':
			return '图块';
		case 'file':
			return '文件';
		default:
			return '未知对象';
	}
};

export function formatGuidContext(ids: string[]): string {
	const entities = resolveGuids(ids);
	if (entities.length === 0) return '';
	const lines = ['## 本次输入直接引用的对象'];
	for (const entity of entities) {
		if (!entity.found) {
			lines.push(`- ${entity.id}：未在项目中找到对应对象；不要臆造其类型，先向用户说明`);
			continue;
		}
		const details = [`类型：${kindLabel(entity.kind)}`];
		if (entity.className) details.push(`元素类型：${entity.className}`);
		if (entity.name) details.push(`名称：${entity.name}`);
		if (entity.filePath) details.push(`文件：${entity.filePath}`);
		if (entity.path.length > 0) details.push(`层级：${entity.path.join(' / ')}`);
		let line = `- ${entity.id}：${details.join('；')}`;
		if (entity.elementReference) {
			line += `；元素引用写法：${entity.elementReference}`;
		}
		if (entity.readProperty) {
			line += `；读取内容写法：{"id":"setString","params":{"variable":{"type":"local","key":"temp"},"operation":"set","operand":{"type":"element","element":{"type":"by-id","presetId":"${entity.id}"},"property":"${entity.readProperty}"}}}`;
		}
		if (entity.commandId) {
			line += `；推荐指令：${entity.commandId}`;
		}
		lines.push(line);
	}
	return lines.join('\n');
}
