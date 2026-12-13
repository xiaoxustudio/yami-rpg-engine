import { beforeEach, describe, expect, it, vi } from 'vitest';
import { executeProjectActions } from '../execute.ts';
import type { ProjectActionProposal } from '../types.ts';

const filesMock = vi.hoisted(() => ({
	createEntity: vi.fn(),
	updateEntity: vi.fn(),
	renameEntity: vi.fn(),
	deleteEntity: vi.fn()
}));

const contextMock = vi.hoisted(() => ({
	getOpenEventItem: vi.fn<() => { id: string } | null>(() => null)
}));
const eventsMock = vi.hoisted(() => ({ emitCustom: vi.fn() }));

vi.mock('../files.ts', () => ({
	createEntity: filesMock.createEntity,
	updateEntity: filesMock.updateEntity,
	renameEntity: filesMock.renameEntity,
	deleteEntity: filesMock.deleteEntity
}));

vi.mock('@app/services/ai/context.ts', () => ({
	getOpenEventItem: contextMock.getOpenEventItem
}));

vi.mock('@app/events/custom-events.ts', () => ({
	emitCustom: eventsMock.emitCustom
}));

beforeEach(() => {
	filesMock.createEntity.mockReset();
	filesMock.updateEntity.mockReset();
	filesMock.renameEntity.mockReset();
	filesMock.deleteEntity.mockReset();
	contextMock.getOpenEventItem.mockReset();
	contextMock.getOpenEventItem.mockReturnValue(null);
	eventsMock.emitCustom.mockReset();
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
		const { results } = await executeProjectActions(proposal);
		expect(results).toHaveLength(2);
		expect(results.every((result) => result.ok)).toBe(true);
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'actors' });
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
		const { results } = await executeProjectActions(proposal);
		expect(results).toHaveLength(1);
		expect(results[0].ok).toBe(false);
		expect(results[0].message).toContain('磁盘满了');
		expect(filesMock.updateEntity).not.toHaveBeenCalled();
	});

	it('事件正在事件窗口打开时拒绝删除', async () => {
		contextMock.getOpenEventItem.mockReturnValue({ id: 'e1' });
		const proposal: ProjectActionProposal = {
			ops: [{ op: 'entity.delete', type: 'event', id: 'e1' }]
		};
		const { results } = await executeProjectActions(proposal);
		expect(results[0].ok).toBe(false);
		expect(filesMock.deleteEntity).not.toHaveBeenCalled();
	});

	it('删除成功时执行并派发事件目录变更', async () => {
		filesMock.deleteEntity.mockResolvedValue('Assets/x.event');
		const proposal: ProjectActionProposal = {
			ops: [{ op: 'entity.delete', type: 'event', id: 'e1' }]
		};
		const { results } = await executeProjectActions(proposal);
		expect(results[0].ok).toBe(true);
		expect(eventsMock.emitCustom).toHaveBeenCalledWith('datachange', { key: 'events' });
	});
});
