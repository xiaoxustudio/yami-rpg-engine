import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { EventEditor } from '@app/commands/event-editor.ts';
import { Data } from '@app/data/data-object.ts';
import { applyProposal, isScriptOnly } from '@app/services/ai/apply.ts';
import type { CommandProposal } from '@app/services/ai/types.ts';

const cases = Command.cases as unknown as Record<string, unknown>;
const originalList = EventEditor.list;
const originalPresets = Data.uiPresets;

afterEach(() => {
	EventEditor.list = originalList;
	Data.uiPresets = originalPresets;
});

beforeEach(() => {
	cases.showText = { parse: () => [{ text: 'ok' }] };
	cases.brokenCmd = {
		parse: () => {
			throw new TypeError("Cannot read properties of undefined (reading 'type')");
		}
	};
	cases.script = { parse: () => [{ text: 'ok' }] };
	cases.placeholderCmd = { parse: () => [{ text: 'ok' }] };
	cases.setText = { parse: () => [{ text: 'ok' }] };
	cases.setString = { parse: () => [{ text: 'ok' }] };
});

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

	it('参数结构不合法时不写入，并返回具体原因', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(proposal({ commands: [{ id: 'brokenCmd', params: {} }] }), {
			list: { insertCommandsAt: insert },
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('brokenCmd');
		expect(insert).not.toHaveBeenCalled();
	});

	it('插入过程中抛错时回滚并报告失败', () => {
		const undo = vi.fn();
		const result = applyProposal(proposal(), {
			list: {
				insertCommandsAt: () => {
					throw new Error('render failed');
				},
				undo
			},
			eventId: 'event-1',
			rev: 'rev-1',
			lineCount: 5
		});
		expect(result.ok === false && result.code).toBe('invalid');
		expect(undo).toHaveBeenCalled();
	});

	it('子指令参数也会被校验', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'showText',
						params: { text: 'x' },
						commands: [{ id: 'brokenCmd', params: {} }]
					}
				]
			}),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(insert).not.toHaveBeenCalled();
	});

	it('只有占位值的参数被拒绝', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'placeholderCmd',
						params: { element: { type: 'trigger' }, properties: [] }
					}
				]
			}),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('占位');
		expect(insert).not.toHaveBeenCalled();
	});

	it('setText 属性值使用无效的 {type:"variable"} 时给出提示', () => {
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p1' },
							properties: [
								{
									key: 'content',
									value: {
										type: 'variable',
										variable: { type: 'local', key: 'x' }
									}
								}
							]
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('文本字符串');
	});

	it('setString 变量使用无效的 {type:"variable"} 时给出提示', () => {
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setString',
						params: {
							variable: { type: 'variable', key: 'x' },
							operation: 'set',
							operand: { type: 'constant', value: '1' }
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('{type:"variable"}');
	});

	it('setText 变量引用缺少 key 时拒绝', () => {
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p1' },
							properties: [{ key: 'content', value: { type: 'local', key: '' } }]
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('文本字符串');
	});

	it('setText properties 为空时拒绝', () => {
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p1' },
							properties: []
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('properties 不能为空');
	});

	it('setText 属性 key 不是合法属性名时拒绝', () => {
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p1' },
							properties: [{ key: 'text', value: 'hi' }]
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('key "text" 无效');
	});

	it('setText 内容变量对象自动转换为文本标签', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p1' },
							properties: [{ key: 'content', value: { type: 'local', key: 'text' } }]
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(insert).toHaveBeenCalledWith(
			4,
			[
				{
					id: 'setText',
					params: {
						element: { type: 'by-id', presetId: 'p1' },
						properties: [{ key: 'content', value: '<local:text>' }]
					}
				}
			],
			'after'
		);
	});

	it('setText 内容使用变量标签字符串时可插入', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p1' },
							properties: [{ key: 'content', value: '<local:text>' }]
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(insert).toHaveBeenCalled();
	});

	it('按钮元素的 setText 自动转换为 setButton 后插入', () => {
		Data.uiPresets = {
			'p-button': { uiId: 'u1', data: { class: 'button' } }
		} as never;
		cases.setButton = { parse: () => [{ text: 'ok' }] };
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'by-id', presetId: 'p-button' },
							properties: [{ key: 'content', value: '你好' }]
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(insert).toHaveBeenCalledWith(
			4,
			[
				{
					id: 'setButton',
					params: {
						element: { type: 'by-id', presetId: 'p-button' },
						properties: [{ key: 'content', value: '你好' }]
					}
				}
			],
			'after'
		);
		delete cases.setButton;
	});

	it('setString 缺少 operand 时拒绝', () => {
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setString',
						params: {
							variable: { type: 'local', key: 'text' },
							operation: 'set'
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('缺少 operand');
	});

	it('禁用前缀 ! 不影响脚本判定与参数校验', () => {
		expect(isScriptOnly([{ id: '!script', params: { script: '1' } }])).toBe(true);
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: '!setText',
						params: { element: { type: 'by-id', presetId: 'p1' }, properties: [] }
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('properties 不能为空');
	});

	it('禁用前缀 ! 的指令可以正常插入并保留前缀', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({ commands: [{ id: '!showText', params: { text: 'x' } }] }),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(insert).toHaveBeenCalledWith(
			4,
			[{ id: '!showText', params: { text: 'x' } }],
			'after'
		);
	});

	it('setString 校验失败时附带真实参数结构提示', () => {
		cases.setString = {
			fields: [{ key: 'variable' }, { key: 'operation' }, { key: 'operand' }],
			parse: () => {
				throw new TypeError("Cannot read properties of undefined (reading 'type')");
			}
		};
		const result = applyProposal(
			proposal({
				commands: [
					{
						id: 'setString',
						params: {
							variable: { type: 'local', key: 'text' },
							operation: 'set',
							operandType: 'script',
							script: '1'
						}
					}
				]
			}),
			{
				list: { insertCommandsAt: vi.fn(() => [1, 1]) },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('operand');
		delete cases.setString;
	});

	it('作用域在插入前解析为具体 id', () => {
		EventEditor.list = { read: () => ({ id: 'event-9' }) } as never;
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({ commands: [{ id: 'showText', params: { text: '@当前事件' } }] }),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(insert).toHaveBeenCalledWith(
			4,
			[{ id: 'showText', params: { text: 'event-9' } }],
			'after'
		);
	});

	it('clear 动作清空全部指令', () => {
		const selectAll = vi.fn();
		const remove = vi.fn();
		const result = applyProposal(
			{ ...proposal({ commands: [] }), action: 'clear' },
			{
				list: { insertCommandsAt: vi.fn(), selectAll, delete: remove },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(selectAll).toHaveBeenCalledTimes(1);
		expect(remove).toHaveBeenCalledTimes(1);
	});

	it('delete 动作按范围删除', () => {
		const select = vi.fn();
		const remove = vi.fn();
		const result = applyProposal(
			{
				...proposal({ commands: [] }),
				action: 'delete',
				range: { start: 2, end: 3 }
			},
			{
				list: { insertCommandsAt: vi.fn(), select, delete: remove },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(select).toHaveBeenCalledWith(1, 2);
		expect(remove).toHaveBeenCalledTimes(1);
	});

	it('replace 动作先删除范围再插入', () => {
		const select = vi.fn();
		const remove = vi.fn();
		const insert = vi.fn(() => [0, 0]);
		const result = applyProposal(
			{
				...proposal({
					commands: [{ id: 'showText', params: { text: 'x' } }]
				}),
				action: 'replace',
				range: { start: 2, end: 2 }
			},
			{
				list: { insertCommandsAt: insert, select, delete: remove },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok).toBe(true);
		expect(select).toHaveBeenCalledWith(1, 1);
		expect(remove).toHaveBeenCalledTimes(1);
		expect(insert).toHaveBeenCalledWith(1, expect.any(Array), 'after');
	});

	it('clear 动作在列表不支持时拒绝', () => {
		const result = applyProposal(
			{ ...proposal({ commands: [] }), action: 'clear' },
			{
				list: { insertCommandsAt: vi.fn() },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
	});

	it('无法识别的作用域阻止插入', () => {
		const insert = vi.fn(() => [1, 1]);
		const result = applyProposal(
			proposal({ commands: [{ id: 'showText', params: { text: '@未知对象' } }] }),
			{
				list: { insertCommandsAt: insert },
				eventId: 'event-1',
				rev: 'rev-1',
				lineCount: 5
			}
		);
		expect(result.ok === false && result.code).toBe('invalid');
		expect(result.ok === false && result.message).toContain('无法识别的作用域');
		expect(insert).not.toHaveBeenCalled();
	});
});
