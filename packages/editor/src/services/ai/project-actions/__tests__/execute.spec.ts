import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import { Window } from '@app/tools/window-object.ts';
import { executeProjectActions } from '../execute.ts';
import type { ProjectActionProposal } from '../types.ts';

const filesMock = vi.hoisted(() => ({
	createEntity: vi.fn(),
	updateEntity: vi.fn(),
	renameEntity: vi.fn(),
	deleteEntity: vi.fn(),
	findEntityMeta: vi.fn()
}));

const attributeMock = vi.hoisted(() => ({
	createAttribute: vi.fn(),
	updateAttribute: vi.fn(),
	deleteAttribute: vi.fn()
}));

const objectMock = vi.hoisted(() => ({
	createObject: vi.fn(),
	updateObject: vi.fn(),
	deleteObject: vi.fn()
}));

const contextMock = vi.hoisted(() => ({
	getOpenEventItem: vi.fn<() => { id: string } | null>(() => null)
}));
const eventsMock = vi.hoisted(() => ({ emitCustom: vi.fn() }));
const inspectorMock = vi.hoisted(() => ({
	meta: { guid: 'a1' } as { guid?: string } | null,
	refresh: vi.fn()
}));

vi.mock('../files.ts', () => ({
	createEntity: filesMock.createEntity,
	updateEntity: filesMock.updateEntity,
	renameEntity: filesMock.renameEntity,
	deleteEntity: filesMock.deleteEntity,
	findEntityMeta: filesMock.findEntityMeta
}));

vi.mock('../attributes.ts', () => ({
	createAttribute: attributeMock.createAttribute,
	updateAttribute: attributeMock.updateAttribute,
	deleteAttribute: attributeMock.deleteAttribute
}));

vi.mock('../objects.ts', () => ({
	createObject: objectMock.createObject,
	updateObject: objectMock.updateObject,
	deleteObject: objectMock.deleteObject
}));

vi.mock('@app/services/ai/context.ts', () => ({
	getOpenEventItem: contextMock.getOpenEventItem
}));

vi.mock('@app/events/custom-events.ts', () => ({
	emitCustom: eventsMock.emitCustom
}));

vi.mock('@app/stores/inspector.ts', () => ({
	getInspectorStore: () => ({
		getMeta: () => inspectorMock.meta,
		refresh: inspectorMock.refresh
	})
}));

const originalIsWindowOpen = Window.isWindowOpen;
const originalEventData = EventEditor.data;

const setWindowOpen = (ids: string[]): void => {
	Window.isWindowOpen = (id: string) => ids.includes(id);
};

beforeEach(() => {
	filesMock.createEntity.mockReset();
	filesMock.updateEntity.mockReset();
	filesMock.renameEntity.mockReset();
	filesMock.deleteEntity.mockReset();
	filesMock.findEntityMeta.mockReset();
	filesMock.findEntityMeta.mockReturnValue({ guid: 'a1', path: 'a.actor' });
	attributeMock.createAttribute.mockReset();
	attributeMock.updateAttribute.mockReset();
	attributeMock.deleteAttribute.mockReset();
	objectMock.createObject.mockReset();
	objectMock.updateObject.mockReset();
	objectMock.deleteObject.mockReset();
	contextMock.getOpenEventItem.mockReset();
	contextMock.getOpenEventItem.mockReturnValue(null);
	eventsMock.emitCustom.mockReset();
	inspectorMock.meta = { guid: 'a1' };
	inspectorMock.refresh.mockReset();
	EventEditor.data = null;
	Window.isWindowOpen = () => false;
});

afterEach(() => {
	Window.isWindowOpen = originalIsWindowOpen;
	EventEditor.data = originalEventData;
});

describe('executeProjectActions', () => {
	it('按顺序执行并派发 datachange', async () => {
		filesMock.createEntity.mockResolvedValue({ id: 'a1', path: 'Assets/a.actor' });
		filesMock.updateEntity.mockResolvedValue({ id: 'a1', changed: ['speed'] });
		const proposal: ProjectActionProposal = {
			ops: [
				{ op: 'entity.create', type: 'actor', name: '新角色' },
				{ op: 'entity.update', type: 'actor', id: 'a1', patch: { speed: 5 } }
			]
		};
		const outcome = await executeProjectActions(proposal);
		expect(outcome.status).toBe('done');
		expect(outcome.results).toHaveLength(2);
		expect(outcome.results.every((result) => result.ok)).toBe(true);
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'actors' });
		expect(inspectorMock.refresh).toHaveBeenCalledTimes(1);
	});

	it('遇到失败立即停止并保留失败结果', async () => {
		filesMock.createEntity.mockRejectedValue(new Error('磁盘满了'));
		filesMock.updateEntity.mockResolvedValue({ id: 'a1', changed: ['speed'] });
		const proposal: ProjectActionProposal = {
			ops: [
				{ op: 'entity.create', type: 'actor', name: '新角色' },
				{ op: 'entity.update', type: 'actor', id: 'a1', patch: { speed: 5 } }
			]
		};
		const outcome = await executeProjectActions(proposal);
		expect(outcome.status).toBe('done');
		expect(outcome.results).toHaveLength(1);
		expect(outcome.results[0].ok).toBe(false);
		expect(outcome.results[0].message).toContain('磁盘满了');
		expect(filesMock.updateEntity).not.toHaveBeenCalled();
	});

	it('事件正在事件窗口打开时先等待用户操作', async () => {
		EventEditor.data = [{ id: 'e1', name: '演示事件' }] as never;
		setWindowOpen(['event']);
		const proposal: ProjectActionProposal = {
			ops: [{ op: 'entity.delete', type: 'event', id: 'e1' }]
		};
		const outcome = await executeProjectActions(proposal);
		expect(outcome.status).toBe('waiting');
		expect(outcome.wait?.kind).toBe('close-event');
		expect(outcome.wait?.opIndex).toBe(0);
		expect(outcome.results).toHaveLength(0);
		expect(filesMock.deleteEntity).not.toHaveBeenCalled();
	});

	it('用户关闭事件后从阻塞的操作继续', async () => {
		filesMock.deleteEntity.mockResolvedValue('Assets/e.event');
		const proposal: ProjectActionProposal = {
			ops: [{ op: 'entity.delete', type: 'event', id: 'e1' }]
		};
		setWindowOpen([]);
		const outcome = await executeProjectActions(proposal, { startIndex: 0, results: [] });
		expect(outcome.status).toBe('done');
		expect(filesMock.deleteEntity).toHaveBeenCalledTimes(1);
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'events' });
	});

	it('对象属性窗口打开时等待，关闭后执行', async () => {
		attributeMock.createAttribute.mockReturnValue({ id: 'attr-1' });
		const proposal: ProjectActionProposal = {
			ops: [
				{
					op: 'attribute.create',
					group: 'actor',
					key: 'level',
					name: '等级',
					type: 'number'
				}
			]
		};
		setWindowOpen(['attribute']);
		const waiting = await executeProjectActions(proposal);
		expect(waiting.status).toBe('waiting');
		expect(waiting.wait?.kind).toBe('close-attribute');
		expect(attributeMock.createAttribute).not.toHaveBeenCalled();

		setWindowOpen([]);
		const done = await executeProjectActions(proposal, { startIndex: 0, results: [] });
		expect(done.status).toBe('done');
		expect(attributeMock.createAttribute).toHaveBeenCalledTimes(1);
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'attribute' });
	});

	it('场景/UI 对象操作派发对应数据 key', async () => {
		objectMock.createObject.mockResolvedValue({ presetId: 'p1', path: 'scene-1' });
		objectMock.updateObject.mockResolvedValue({ presetId: 'p2', changed: ['transform.x'] });
		const proposal: ProjectActionProposal = {
			ops: [
				{ op: 'object.create', assetType: 'scene', assetId: 'scene-1', class: 'actor' },
				{
					op: 'object.update',
					assetType: 'ui',
					assetId: 'ui-1',
					presetId: 'p2',
					patch: { 'transform.x': 10 }
				}
			]
		};
		const outcome = await executeProjectActions(proposal);
		expect(outcome.status).toBe('done');
		expect(outcome.results.every((result) => result.ok)).toBe(true);
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'scenes' });
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'ui' });
	});
});
