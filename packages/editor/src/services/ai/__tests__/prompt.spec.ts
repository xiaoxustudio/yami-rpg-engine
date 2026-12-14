import { afterEach, describe, expect, it } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { buildMessages, buildSystemPrompt } from '@app/services/ai/prompt.ts';
import type { EventScriptSnapshot, ProjectIndex } from '@app/services/ai/types.ts';

const snapshot: EventScriptSnapshot = {
	eventId: 'event-1',
	name: '标题画面',
	filter: 'local',
	type: '鼠标点击',
	enabled: true,
	rev: 'rev-1',
	lineCount: 2,
	lines: [
		{ line: 1, text: '调用: @5 新的游戏', indent: 0, folded: false },
		{ line: 2, text: '', indent: 0, folded: false }
	],
	truncated: false
};

const index: ProjectIndex = {
	name: '示例项目',
	actors: [{ id: 'a1', name: '主角' }],
	variables: ['金币'],
	events: ['初始化'],
	truncated: false
};

const cases = Command.cases as unknown as Record<string, unknown>;

afterEach(() => {
	delete cases.showText;
});

describe('ai prompt', () => {
	it('系统提示包含事件脚本、项目索引与指令结构', () => {
		cases.showText = { fields: [{ key: 'text' }] };
		const prompt = buildSystemPrompt(snapshot, index);
		expect(prompt).toContain('标题画面');
		expect(prompt).toContain('1\t调用: @5 新的游戏');
		expect(prompt).toContain('示例项目');
		expect(prompt).toContain('主角');
		expect(prompt).toContain('showText：参数：text');
		expect(prompt).toContain('[[line:');
	});

	it('消息序列：system → 相关角色 → 提案规则 → 历史 → 用户', () => {
		const messages = buildMessages({
			snapshot,
			index,
			actorDetails: ['主角（id: a1）'],
			history: [
				{ role: 'user', content: '上一问' },
				{ role: 'assistant', content: '上一答' }
			],
			text: '第 1 行是什么'
		});
		expect(messages[0].role).toBe('system');
		expect(messages[1].content).toContain('相关角色');
		expect(messages.some((message) => message.content.includes('yami-commands'))).toBe(true);
		expect(messages.at(-2)?.content).toBe('上一答');
		expect(messages.at(-1)).toEqual({ role: 'user', content: '第 1 行是什么' });
	});

	it('上下文索引块进入系统提示', () => {
		const prompt = buildSystemPrompt(snapshot, index, {
			contextIndexContext: '## 用户上下文索引\n- [actor] 主角：Assets/角色/主角.actor'
		});
		expect(prompt).toContain('用户上下文索引');
		expect(prompt).toContain('Assets/角色/主角.actor');
	});

	it('关闭外发事件内容时不带脚本正文与角色清单', () => {
		const messages = buildMessages({
			snapshot,
			index,
			actorDetails: ['主角（id: a1）'],
			history: [],
			text: '这个事件做什么',
			includeContext: false
		});
		expect(messages[0].content).not.toContain('调用: @5 新的游戏');
		expect(messages[0].content).not.toContain('示例项目');
		expect(messages[0].content).toContain('未提供指令正文');
		expect(messages.some((message) => message.content.includes('相关角色'))).toBe(false);
	});

	it('补充要求追加在系统提示末尾', () => {
		const messages = buildMessages({
			snapshot,
			index,
			actorDetails: [],
			history: [],
			text: '继续',
			systemPromptExtra: '保持回答简短'
		});
		expect(messages[0].content).toContain('## 用户补充要求');
		expect(messages[0].content).toContain('保持回答简短');
	});

	it('系统提示要求优先用内置指令组织流程，script 可配合使用', () => {
		const prompt = buildSystemPrompt(snapshot, index);
		expect(prompt).toContain('优先用内置指令组织流程');
		expect(prompt).toContain('可以与内置指令配合使用');
		expect(prompt).toContain('不要把整段逻辑都写进一个 script');
	});

	it('系统提示包含自动解析的指令参数结构', () => {
		const prompt = buildSystemPrompt(snapshot, index);
		expect(prompt).toContain('## 指令参数结构（自动解析）');
		expect(prompt).toContain('由编辑器中的指令定义与项目内真实指令自动提取');
	});

	it('系统提示包含元素类型与指令选择指南', () => {
		cases.setButton = { fields: [] };
		const prompt = buildSystemPrompt(snapshot, index);
		expect(prompt).toContain('## 元素类型与指令选择');
		expect(prompt).toContain('button 元素：setButton');
		expect(prompt).toContain('不要用 setText');
		delete cases.setButton;
	});

	it('输入中的 GUID 对象上下文进入系统提示', () => {
		const messages = buildMessages({
			snapshot,
			index,
			actorDetails: [],
			history: [],
			text: '引用 102f385c0ceec6cc',
			guidContext: '## 本次输入直接引用的对象\n- 102f385c0ceec6cc：类型：UI 元素'
		});
		expect(messages[0].content).toContain('## 本次输入直接引用的对象');
		expect(messages[0].content).toContain('102f385c0ceec6cc');
	});

	it('系统提示包含作用域引用说明与示例', () => {
		const prompt = buildSystemPrompt(snapshot, index);
		expect(prompt).toContain('## 作用域引用');
		expect(prompt).toContain('@当前事件');
		expect(prompt).toContain('@当前检查器对象');
		expect(prompt).toContain('@当前选择指令');
		expect(prompt).toContain('@当前打开标签页');
		expect(prompt).toContain('"presetId":"@当前检查器对象"');
	});

	it('系统提示包含文件访问与编辑器状态说明', () => {
		const prompt = buildSystemPrompt(snapshot, index);
		expect(prompt).toContain('## 项目文件与编辑器状态');
		expect(prompt).toContain('yami-query');
		expect(prompt).toContain('yami-files');
		expect(prompt).toContain('## 项目文件索引');
		expect(prompt).toContain('## 编辑器状态');
	});
});
