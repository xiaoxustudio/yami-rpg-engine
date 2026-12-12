import { afterEach, describe, expect, it } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { parseProposal, toCommandData } from '@app/services/ai/proposal.ts';
import type { EventScriptSnapshot } from '@app/services/ai/types.ts';

const snapshot: EventScriptSnapshot = {
	eventId: 'event-1',
	name: 'demo',
	filter: 'local',
	type: '',
	enabled: true,
	rev: 'rev-1',
	lineCount: 5,
	lines: [],
	truncated: false
};

const cases = Command.cases as unknown as Record<string, unknown>;

const seed = (): void => {
	cases.showText = { fields: [{ key: 'text', required: true }] };
	cases.ifBranch = { fields: [], children: true };
};

const block = (payload: unknown): string =>
	'说明\n```yami-commands\n' + JSON.stringify(payload) + '\n```';

afterEach(() => {
	delete cases.showText;
	delete cases.ifBranch;
});

describe('parseProposal', () => {
	it('没有代码块时只返回正文', () => {
		const result = parseProposal('这个事件调用了新的游戏', snapshot);
		expect(result.proposal).toBeNull();
		expect(result.errors).toEqual([]);
		expect(result.body).toBe('这个事件调用了新的游戏');
	});

	it('解析合法提案并去掉代码块', () => {
		seed();
		const text = block({
			targetLine: 3,
			commands: [{ id: 'showText', params: { text: 'hello' } }]
		});
		const result = parseProposal(text, snapshot);
		expect(result.errors).toEqual([]);
		expect(result.body).toBe('说明');
		expect(result.proposal?.targetLine).toBe(3);
		expect(result.proposal?.commands[0].id).toBe('showText');
		expect(result.proposal?.rev).toBe('rev-1');
		expect(result.proposal?.eventId).toBe('event-1');
	});

	it('未知指令 id 报错且不产出提案', () => {
		seed();
		const result = parseProposal(
			block({ commands: [{ id: 'notACommand', params: {} }] }),
			snapshot
		);
		expect(result.proposal).toBeNull();
		expect(result.errors[0]).toContain('未知指令');
	});

	it('缺少必填参数时报错', () => {
		seed();
		const result = parseProposal(
			block({ commands: [{ id: 'showText', params: {} }] }),
			snapshot
		);
		expect(result.proposal).toBeNull();
		expect(result.errors[0]).toContain('text');
	});

	it('非法 JSON 报错', () => {
		const result = parseProposal('说明\n```yami-commands\n{ nope }\n```', snapshot);
		expect(result.proposal).toBeNull();
		expect(result.errors[0]).toContain('JSON');
	});

	it('缺少 commands 报错', () => {
		const result = parseProposal(block({ targetLine: 1 }), snapshot);
		expect(result.proposal).toBeNull();
		expect(result.errors[0]).toContain('commands');
	});

	it('targetLine 会被夹到有效范围', () => {
		seed();
		const high = parseProposal(
			block({ targetLine: 99, commands: [{ id: 'showText', params: { text: 'x' } }] }),
			snapshot
		);
		expect(high.proposal?.targetLine).toBe(5);
		const low = parseProposal(
			block({ targetLine: -5, commands: [{ id: 'showText', params: { text: 'x' } }] }),
			snapshot
		);
		expect(low.proposal?.targetLine).toBe(-1);
	});

	it('子指令递归校验并保留结构', () => {
		seed();
		const result = parseProposal(
			block({
				commands: [
					{
						id: 'ifBranch',
						params: {},
						commands: [{ id: 'showText', params: { text: 'inside' } }]
					}
				]
			}),
			snapshot
		);
		expect(result.errors).toEqual([]);
		const data = toCommandData(result.proposal!.commands);
		expect(data[0].commands).toHaveLength(1);
	});

	it('接受禁用前缀 ! 的指令 id', () => {
		cases.callEvent = { fields: [] };
		const result = parseProposal(
			block({ commands: [{ id: '!callEvent', params: {} }] }),
			snapshot
		);
		expect(result.errors).toEqual([]);
		expect(result.proposal?.commands[0].id).toBe('!callEvent');
		delete cases.callEvent;
	});

	it('解析 clear 动作', () => {
		const result = parseProposal(block({ action: 'clear', commands: [] }), snapshot);
		expect(result.errors).toEqual([]);
		expect(result.proposal?.action).toBe('clear');
		expect(result.proposal?.commands).toEqual([]);
	});

	it('解析 delete 范围', () => {
		const result = parseProposal(
			block({ action: 'delete', range: { start: 2, end: 3 } }),
			snapshot
		);
		expect(result.errors).toEqual([]);
		expect(result.proposal?.action).toBe('delete');
		expect(result.proposal?.range).toEqual({ start: 2, end: 3 });
	});

	it('解析 replace 并校验范围', () => {
		seed();
		const result = parseProposal(
			block({
				action: 'replace',
				range: { start: 1, end: 1 },
				commands: [{ id: 'showText', params: { text: 'x' } }]
			}),
			snapshot
		);
		expect(result.errors).toEqual([]);
		expect(result.proposal?.action).toBe('replace');
		expect(result.proposal?.commands).toHaveLength(1);
	});

	it('范围超出行数时报错', () => {
		const result = parseProposal(
			block({ action: 'delete', range: { start: 4, end: 9 } }),
			snapshot
		);
		expect(result.proposal).toBeNull();
		expect(result.errors[0]).toContain('range 超出');
	});
});
