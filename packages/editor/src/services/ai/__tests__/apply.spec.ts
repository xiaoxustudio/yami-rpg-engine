import { describe, expect, it, vi } from 'vitest';
import { applyProposal } from '@app/services/ai/apply.ts';
import type { CommandProposal } from '@app/services/ai/types.ts';

const proposal = (overrides: Partial<CommandProposal> = {}): CommandProposal => ({
	eventId: 'event-1',
	rev: 'rev-1',
	targetLine: -1,
	commands: [{ id: 'showText', params: { text: 'hi' } }],
	warnings: [],
	...overrides
});

describe('applyProposal', () => {
	it('缺列表时拒绝', () => {
		const result = applyProposal(proposal(), {
			list: null,
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.code).toBe('no-list');
	});

	it('事件不匹配时拒绝', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(proposal({ eventId: 'other' }), {
			list: { insertCommandsAt: insert },
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(result.ok === false && result.code).toBe('wrong-event');
		expect(insert).not.toHaveBeenCalled();
	});

	it('rev 不一致时按冲突拒绝', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(proposal(), {
			list: { insertCommandsAt: insert },
			eventId: 'event-1',
			rev: 'rev-2',
			lineCount: 5
		});
		expect(result.ok === false && result.code).toBe('conflict');
		expect(insert).not.toHaveBeenCalled();
	});

	it('targetLine 转成锚点行并在其后插入', () => {
		const insert = vi.fn(() => [3, 3]);
		const result = applyProposal(proposal({ targetLine: 3 }), {
			list: { insertCommandsAt: insert },
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(result.ok).toBe(true);
		expect(insert).toHaveBeenCalledWith(2, expect.any(Array), 'after');
	});

	it('未指定 targetLine 时追加到末行之后', () => {
		const insert = vi.fn(() => [4, 4]);
		applyProposal(proposal(), {
			list: { insertCommandsAt: insert },
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(insert).toHaveBeenCalledWith(4, expect.any(Array), 'after');
	});

	it('插入失败（返回空范围）时报告 empty', () => {
		const result = applyProposal(proposal(), {
			list: { insertCommandsAt: () => [] },
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(result.ok === false && result.code).toBe('empty');
	});
});
