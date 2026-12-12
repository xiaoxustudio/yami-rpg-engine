import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { EventEditor } from '@app/commands/event-editor.ts';
import {
	collectCommandSamples,
	describeCommandStructures,
	formatCommandStructures
} from '@app/services/ai/command-structure.ts';

const cases = Command.cases as unknown as Record<string, Record<string, unknown>>;
const originalList = EventEditor.list;
const originalGetAll = EventEditor.getAllLocalEvents;

const item = {
	id: 'event-1',
	name: 'demo',
	commands: [
		{ id: 'comment', params: { comment: 'hello' } },
		{ id: 'setString', params: { variable: { type: 'local', key: 't' }, operation: 'set' } }
	]
};

beforeEach(() => {
	cases.comment = { fields: [{ key: 'comment', required: true }], customSave: undefined };
	cases.setString = {
		fields: [{ key: 'variable' }, { key: 'operation' }, { key: 'operandType' }],
		customSave: () => undefined
	};
	EventEditor.list = { read: () => item } as never;
	EventEditor.getAllLocalEvents = (() => ({
		'scene-1': [{ commands: [{ id: 'showText', params: { text: 'project sample' } }] }]
	})) as never;
});

afterEach(() => {
	EventEditor.list = originalList;
	EventEditor.getAllLocalEvents = originalGetAll;
	delete cases.comment;
	delete cases.setString;
});

describe('指令结构自动解析', () => {
	it('从当前事件和项目事件收集真实参数样例', () => {
		const samples = collectCommandSamples();
		expect(samples.get('comment')).toEqual({ comment: 'hello' });
		expect(samples.get('showText')).toEqual({ text: 'project sample' });
	});

	it('生成包含字段与运行参数示例的说明', () => {
		const text = formatCommandStructures();
		expect(text).toContain('## 指令参数结构（自动解析）');
		expect(text).toContain('comment：真实运行参数示例：{"comment":"hello"}');
		expect(text).toContain('；参数：comment');
		expect(text).toContain('setString：真实运行参数示例');
		expect(text).toContain('该指令使用自定义保存');
		expect(text).not.toContain('setString：参数：variable');
	});

	it('setText 示例中的变量对象会转换为标签字符串', () => {
		cases.setText = {
			fields: [{ key: 'element' }, { key: 'properties' }],
			customSave: () => undefined
		};
		EventEditor.list = {
			read: () => ({
				commands: [
					{
						id: 'setText',
						params: {
							element: { type: 'trigger' },
							properties: [{ key: 'content', value: { type: 'local', key: 'text' } }]
						}
					}
				]
			})
		} as never;
		const text = formatCommandStructures();
		expect(text).toContain('<local:text>');
		delete cases.setText;
	});

	it('校验失败提示复用自动解析结果', () => {
		const descriptions = describeCommandStructures();
		expect(descriptions.get('comment')).toContain('示例');
		expect(descriptions.get('unused')).toBeUndefined();
	});
});
