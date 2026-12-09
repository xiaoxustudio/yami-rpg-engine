import { describe, expect, it } from 'vitest';
import {
	resolveScopeReferences,
	SUPPORTED_SCOPES,
	type ScopeResolvers
} from '@app/services/ai/scopes.ts';

const resolvers = (eventId = 'evt-1', objectId = 'preset-1'): ScopeResolvers => ({
	currentEventId: () => ({ value: eventId }),
	currentSelectedCommandId: () => ({ value: 'cmd-1' }),
	currentInspectorObjectId: () => ({ value: objectId }),
	currentTabId: () => ({ value: 'tab-1' })
});

describe('作用域引用', () => {
	it('声明当前支持的作用域', () => {
		expect(SUPPORTED_SCOPES.map((scope) => scope.name)).toEqual([
			'当前事件',
			'当前选择指令',
			'当前检查器对象',
			'当前打开标签页'
		]);
	});

	it('把作用域替换为具体 id，并保持外层结构', () => {
		const result = resolveScopeReferences(
			[
				{
					id: 'setText',
					params: {
						element: { type: 'by-id', presetId: '@当前检查器对象' },
						properties: [{ key: 'text', value: { type: 'constant', value: 'hi' } }]
					}
				},
				{ id: 'callEvent', params: { type: 'local', eventId: '@当前事件' } }
			],
			resolvers()
		);
		expect(result.errors).toEqual([]);
		expect(result.commands[0].params).toEqual({
			element: { type: 'by-id', presetId: 'preset-1' },
			properties: [{ key: 'text', value: { type: 'constant', value: 'hi' } }]
		});
		expect(result.commands[1].params).toEqual({ type: 'local', eventId: 'evt-1' });
	});

	it('普通字符串保持原样', () => {
		const result = resolveScopeReferences(
			[{ id: 'showText', params: { text: 'hello @当前事件' } }],
			resolvers()
		);
		expect(result.errors).toEqual([]);
		expect(result.commands[0].params).toEqual({ text: 'hello @当前事件' });
	});

	it('无法识别的作用域报错', () => {
		const result = resolveScopeReferences(
			[{ id: 'showText', params: { text: '@未知对象' } }],
			resolvers()
		);
		expect(result.errors[0]).toContain('无法识别的作用域 @未知对象');
	});

	it('作用域当前不可用时提示用户', () => {
		const result = resolveScopeReferences(
			[{ id: 'showText', params: { text: '@当前检查器对象' } }],
			{
				currentEventId: () => ({ value: 'evt-1' }),
				currentSelectedCommandId: () => ({ value: 'cmd-1' }),
				currentInspectorObjectId: () => ({ reason: '请先在检查器中选中一个对象' }),
				currentTabId: () => ({ value: 'tab-1' })
			}
		);
		expect(result.errors[0]).toContain('@当前检查器对象 当前不可用');
		expect(result.errors[0]).toContain('请先在检查器中选中一个对象');
	});

	it('解析选中指令与当前标签页', () => {
		const result = resolveScopeReferences(
			[
				{ id: 'showText', params: { text: '@当前选择指令' } },
				{ id: 'callEvent', params: { eventId: '@当前打开标签页' } }
			],
			resolvers()
		);
		expect(result.errors).toEqual([]);
		expect(result.commands[0].params).toEqual({ text: 'cmd-1' });
		expect(result.commands[1].params).toEqual({ eventId: 'tab-1' });
	});

	it('选中指令/标签页不可用时提示用户', () => {
		const result = resolveScopeReferences(
			[
				{ id: 'showText', params: { text: '@当前选择指令' } },
				{ id: 'showText', params: { text: '@当前打开标签页' } }
			],
			{
				currentEventId: () => ({ value: 'evt-1' }),
				currentSelectedCommandId: () => ({ reason: '请先在“执行内容”中选中一条指令' }),
				currentInspectorObjectId: () => ({ value: 'preset-1' }),
				currentTabId: () => ({ reason: '当前没有激活的标签页' })
			}
		);
		expect(result.errors[0]).toContain('@当前选择指令 当前不可用');
		expect(result.errors[1]).toContain('@当前打开标签页 当前不可用');
	});

	it('子指令参数同样解析', () => {
		const result = resolveScopeReferences(
			[
				{
					id: 'ifBranch',
					params: {},
					commands: [{ id: 'showText', params: { text: '@当前事件' } }]
				}
			],
			resolvers()
		);
		expect(result.errors).toEqual([]);
		expect(result.commands[0].commands?.[0].params).toEqual({ text: 'evt-1' });
	});
});
