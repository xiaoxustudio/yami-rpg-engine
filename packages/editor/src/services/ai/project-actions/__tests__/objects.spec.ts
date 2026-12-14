import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Data } from '@app/data/data-object.ts';
import { createObject, deleteObject, updateObject } from '../objects.ts';

const sceneMock = vi.hoisted(() => ({
	meta: { guid: 's1' } as { guid: string } | null,
	target: null as Record<string, unknown> | null,
	history: { save: vi.fn() },
	planToSave: vi.fn(),
	updateTargetInfo: vi.fn(),
	updateTargetEditor: vi.fn(),
	requestRendering: vi.fn(),
	list: { addNodeTo: vi.fn(), deleteNode: vi.fn(), createFolder: vi.fn(), update: vi.fn() },
	inspectorTypeMap: { actor: 'sceneActor' } as Record<string, string>,
	registerPreset: vi.fn(),
	unregisterPreset: vi.fn(),
	setTarget: vi.fn(),
	destroyObjectContext: vi.fn(),
	updateTarget: vi.fn(),
	objects: [] as Array<Record<string, unknown>>,
	getDefaultObjectFolder: vi.fn(),
	loadObjects: vi.fn(),
	loadObjectContext: vi.fn()
}));

const uiMock = vi.hoisted(() => ({
	meta: { guid: 'u1' } as { guid: string } | null,
	target: null as Record<string, unknown> | null,
	history: { save: vi.fn() },
	planToSave: vi.fn(),
	list: { update: vi.fn(), addNodeTo: vi.fn(), deleteNode: vi.fn() },
	updateElement: vi.fn(),
	inspectorTypeMap: { text: 'uiText' } as Record<string, string>,
	registerPreset: vi.fn(),
	unregisterPreset: vi.fn(),
	setTarget: vi.fn(),
	deleteElement: vi.fn(),
	updateHover: vi.fn(),
	updateTarget: vi.fn(),
	nodes: [] as Array<Record<string, unknown>>,
	loadElement: vi.fn()
}));

const inspectorMock = vi.hoisted(() => ({
	refresh: vi.fn(),
	create: vi.fn(),
	getEditor: vi.fn()
}));
const emitMock = vi.hoisted(() => vi.fn());
const engineMock = vi.hoisted(() => ({ requestRendering: vi.fn() }));

vi.mock('@app/scene/scene-window.ts', () => ({ Scene: sceneMock }));
vi.mock('@app/engine/ui/ui-singleton.ts', () => ({ UI: uiMock }));
vi.mock('@app/engine/ui/ui-engine.ts', () => ({ UIEngine: engineMock }));
vi.mock('@app/title/title-bar.ts', () => ({ Title: { openTab: vi.fn() } }));
vi.mock('@app/stores/scene.ts', () => ({ getSceneStore: () => ({ state: 'open' }) }));
vi.mock('@app/stores/ui.ts', () => ({ getUIStore: () => ({ state: 'open' }) }));
vi.mock('@app/stores/inspector.ts', () => ({
	getInspectorStore: () => ({
		refresh: inspectorMock.refresh,
		create: inspectorMock.create,
		getEditor: inspectorMock.getEditor
	})
}));
vi.mock('@app/events/custom-events.ts', () => ({ emitCustom: emitMock }));

const dataTarget = Data as unknown as Record<string, unknown>;
const original = {
	scenePresets: dataTarget.scenePresets,
	uiPresets: dataTarget.uiPresets
};

beforeEach(() => {
	dataTarget.scenePresets = {
		p1: {
			sceneId: 's1',
			data: { class: 'actor', name: '主角', x: 1, y: 2, nested: { value: 1 } }
		}
	};
	dataTarget.uiPresets = {
		p2: {
			uiId: 'u1',
			data: { class: 'text', name: '标题', transform: { x: 1, y: 2 } }
		}
	};
	sceneMock.objects = [
		(dataTarget.scenePresets as Record<string, { data: Record<string, unknown> }>).p1.data
	];
	uiMock.nodes = [
		(dataTarget.uiPresets as Record<string, { data: Record<string, unknown> }>).p2.data
	];
	sceneMock.meta = { guid: 's1' };
	sceneMock.objects = [];
	sceneMock.history.save.mockReset();
	sceneMock.planToSave.mockReset();
	sceneMock.requestRendering.mockReset();
	sceneMock.list.addNodeTo.mockReset();
	sceneMock.list.deleteNode.mockReset();
	sceneMock.list.update.mockReset();
	sceneMock.registerPreset.mockReset();
	sceneMock.unregisterPreset.mockReset();
	sceneMock.getDefaultObjectFolder.mockReset();
	sceneMock.loadObjects.mockReset();
	sceneMock.loadObjectContext.mockReset();
	uiMock.meta = { guid: 'u1' };
	uiMock.nodes = [];
	uiMock.history.save.mockReset();
	uiMock.planToSave.mockReset();
	uiMock.list.update.mockReset();
	uiMock.list.addNodeTo.mockReset();
	uiMock.list.deleteNode.mockReset();
	uiMock.registerPreset.mockReset();
	uiMock.unregisterPreset.mockReset();
	uiMock.loadElement.mockReset();
	uiMock.updateElement.mockReset();
	inspectorMock.refresh.mockReset();
	inspectorMock.create.mockReset();
	inspectorMock.getEditor.mockReset();
	emitMock.mockReset();
});

afterEach(() => {
	dataTarget.scenePresets = original.scenePresets;
	dataTarget.uiPresets = original.uiPresets;
});

describe('object actions', () => {
	it('修改场景对象字段并写入撤销记录', async () => {
		const result = await updateObject({
			op: 'object.update',
			assetType: 'scene',
			assetId: 's1',
			presetId: 'p1',
			patch: { x: 5, 'nested.value': 2 }
		});
		const presets = dataTarget.scenePresets as Record<
			string,
			{ data: Record<string, unknown> }
		>;
		expect(presets.p1.data.x).toBe(5);
		expect((presets.p1.data.nested as { value: number }).value).toBe(2);
		expect(result.changed).toEqual(['x', 'nested.value']);
		expect(sceneMock.history.save).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'ai-object-change' })
		);
		expect(sceneMock.planToSave).toHaveBeenCalledTimes(1);
		expect(emitMock).toHaveBeenCalledWith('datachange', { key: 'scenes' });
	});

	it('修改 UI 元素字段并写入撤销记录', async () => {
		const result = await updateObject({
			op: 'object.update',
			assetType: 'ui',
			assetId: 'u1',
			presetId: 'p2',
			patch: { 'transform.x': 10 }
		});
		const presets = dataTarget.uiPresets as Record<string, { data: Record<string, unknown> }>;
		expect((presets.p2.data.transform as { x: number }).x).toBe(10);
		expect(result.changed).toEqual(['transform.x']);
		expect(uiMock.history.save).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'ai-object-change' })
		);
		expect(uiMock.planToSave).toHaveBeenCalledTimes(1);
	});

	it('拒绝不存在的字段与类型不匹配', async () => {
		await expect(
			updateObject({
				op: 'object.update',
				assetType: 'scene',
				assetId: 's1',
				presetId: 'p1',
				patch: { missing: 1 }
			})
		).rejects.toThrow('字段不存在');
		await expect(
			updateObject({
				op: 'object.update',
				assetType: 'scene',
				assetId: 's1',
				presetId: 'p1',
				patch: { x: 'left' }
			})
		).rejects.toThrow('需要数字');
		expect(sceneMock.history.save).not.toHaveBeenCalled();
	});

	it('拒绝跨场景的对象与预设字段', async () => {
		const presets = dataTarget.scenePresets as Record<string, { sceneId: string }>;
		presets.p1.sceneId = 's2';
		await expect(
			updateObject({
				op: 'object.update',
				assetType: 'scene',
				assetId: 's1',
				presetId: 'p1',
				patch: { x: 1 }
			})
		).rejects.toThrow('不属于该场景');
		presets.p1.sceneId = 's1';
		await expect(
			updateObject({
				op: 'object.update',
				assetType: 'scene',
				assetId: 's1',
				presetId: 'p1',
				patch: { presetId: 'p9' }
			})
		).rejects.toThrow('不合法');
	});

	it('创建场景对象并注册预设', async () => {
		const node = { class: 'actor', name: 'Actor', presetId: '', x: 0, y: 0, children: [] };
		inspectorMock.create.mockReturnValue(node);
		sceneMock.getDefaultObjectFolder.mockReturnValue(null);
		sceneMock.list.addNodeTo.mockImplementation((value: Record<string, unknown>) => {
			sceneMock.objects.push(value);
		});
		sceneMock.registerPreset.mockImplementation((value: { presetId: string }) => {
			value.presetId = 'p-new';
			(dataTarget.scenePresets as Record<string, unknown>)['p-new'] = {
				sceneId: 's1',
				data: value
			};
		});
		const result = await createObject({
			op: 'object.create',
			assetType: 'scene',
			assetId: 's1',
			class: 'actor',
			name: '新角色',
			x: 3,
			y: 4,
			fields: { name: '自定义' }
		});
		expect(result.presetId).toBe('p-new');
		expect(node.x).toBe(3);
		expect(node.y).toBe(4);
		expect(node.name).toBe('自定义');
		expect(sceneMock.list.addNodeTo).toHaveBeenCalledTimes(1);
		expect(sceneMock.loadObjectContext).toHaveBeenCalledTimes(1);
		expect(emitMock).toHaveBeenCalledWith('datachange', { key: 'scenes' });
	});

	it('创建 UI 元素并注册预设', async () => {
		const node = {
			class: 'text',
			name: 'Text',
			presetId: '',
			transform: { x: 0, y: 0 },
			children: []
		};
		inspectorMock.create.mockReturnValue(node);
		uiMock.list.addNodeTo.mockImplementation((value: Record<string, unknown>) => {
			uiMock.nodes.push(value);
		});
		uiMock.registerPreset.mockImplementation((value: { presetId: string }) => {
			value.presetId = 'p-ui';
			(dataTarget.uiPresets as Record<string, unknown>)['p-ui'] = {
				uiId: 'u1',
				data: value
			};
		});
		const result = await createObject({
			op: 'object.create',
			assetType: 'ui',
			assetId: 'u1',
			class: 'text',
			name: '标题',
			x: 10,
			y: 20
		});
		expect(result.presetId).toBe('p-ui');
		expect((node.transform as { x: number }).x).toBe(10);
		expect(uiMock.list.addNodeTo).toHaveBeenCalledTimes(1);
		expect(uiMock.loadElement).toHaveBeenCalledTimes(1);
		expect(emitMock).toHaveBeenCalledWith('datachange', { key: 'ui' });
	});

	it('删除场景对象', async () => {
		const result = await deleteObject({
			op: 'object.delete',
			assetType: 'scene',
			assetId: 's1',
			presetId: 'p1'
		});
		expect(result.presetId).toBe('p1');
		expect(sceneMock.list.deleteNode).toHaveBeenCalledTimes(1);
		expect(sceneMock.unregisterPreset).toHaveBeenCalledTimes(1);
		expect(emitMock).toHaveBeenCalledWith('datachange', { key: 'scenes' });
	});
});
