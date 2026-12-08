import { Command } from '@app/commands/command-object.ts';
import { getYamiI18n } from '@app/i18n';
import type { AiChatMessage } from '@app/services/ipc/ai-api.ts';
import { formatScript } from './context.ts';
import type { EventScriptSnapshot, ProjectIndex } from './types.ts';

interface CommandSchemaLike {
	name?: string;
	fields?: Array<{ key?: string; required?: boolean }>;
}

export interface PromptOptions {
	includeEventContext?: boolean;
	systemPromptExtra?: string;
}

const answerLanguage = (): string => {
	const locale = String(getYamiI18n().global.locale.value ?? 'zh-CN');
	return locale.toLowerCase().startsWith('en') ? 'English' : '简体中文';
};

const catalogLines = (): string => {
	const cases = Command.cases as unknown as Record<string, CommandSchemaLike>;
	const lines: string[] = [];
	for (const [id, schema] of Object.entries(cases)) {
		const fields = (schema?.fields ?? [])
			.map((field) => field?.key)
			.filter((key): key is string => typeof key === 'string');
		lines.push(fields.length > 0 ? `${id}: ${fields.join(', ')}` : id);
	}
	lines.sort();
	return lines.join('\n');
};

const indexBlock = (index: ProjectIndex): string => {
	const actors = index.actors.map((actor) => `${actor.name}（id: ${actor.id}）`).join('、');
	const variables = index.variables.join('、');
	const events = index.events.join('、');
	const parts = [
		`项目：${index.name || '未命名项目'}`,
		`角色（${index.actors.length}）：${actors || '无'}`,
		`变量：${variables || '无'}`,
		`事件：${events || '无'}`
	];
	if (index.truncated) parts.push('（项目索引已截断，只列出部分条目）');
	return parts.join('\n');
};

const contextDisabledBlock = (snapshot: EventScriptSnapshot): string =>
	[
		'## 当前事件',
		`事件：${snapshot.name}`,
		`行数：${snapshot.lineCount}`,
		'（用户已关闭「允许外发事件内容」，未提供指令正文、项目清单与角色详情；请根据用户描述回答，不要猜测具体行内容）'
	].join('\n');

const rules = (): string =>
	[
		'## 规则',
		'1. 只能依据给出的“当前事件”和“项目索引”回答；不确定时直接说明，不要编造事件内容、指令 id、参数取值或行号。',
		'2. 引用具体行时使用 [[line:行号]] 标记，行号必须来自当前事件的行号。',
		'3. 行号以“执行内容”左侧行号槽为准；折叠块只占一行，内部指令不可按行号引用。',
		'4. 新建指令时只能使用下方指令目录中的 id；参数必须是 JSON 值；子指令放进 commands 数组。',
		'5. 你只能提出建议，不能直接修改事件；需要写入时由用户点击“插入”确认。'
	].join('\n');

export function buildSystemPrompt(
	snapshot: EventScriptSnapshot,
	index: ProjectIndex,
	options: PromptOptions = {}
): string {
	const includeContext = options.includeEventContext !== false;
	const extra = (options.systemPromptExtra ?? '').trim();
	const parts = [
		'你是《Yami RPG Editor》事件编辑器内置的 AI 助手，帮助用户读懂当前事件、回答问题并起草事件指令。',
		`回答语言：${answerLanguage()}。`,
		rules(),
		['## 指令目录（id: 参数）', catalogLines()].join('\n')
	];
	if (includeContext) {
		parts.push(['## 当前项目', indexBlock(index)].join('\n'));
		parts.push(['## 当前事件', formatScript(snapshot)].join('\n'));
	} else {
		parts.push(contextDisabledBlock(snapshot));
	}
	if (extra) parts.push(['## 用户补充要求', extra].join('\n'));
	return parts.join('\n\n');
}

export function buildProposalRules(): string {
	return [
		'当用户要求你编写或补全一段事件逻辑时，在普通回答之后追加一个 ```yami-commands 代码块，内容为 JSON：',
		'{ "targetLine": 行号, "commands": [ { "id": "指令id", "params": { ... }, "commands": [子指令] } ] }',
		'targetLine 表示插入位置（在这些行之后插入）；省略时默认插入到当前选中行之后。',
		'commands 内不要出现 JSON 注释、尾随逗号或未列出的指令 id。'
	].join('\n');
}

export function buildMessages(input: {
	snapshot: EventScriptSnapshot;
	index: ProjectIndex;
	actorDetails: string[];
	history: Array<{ role: 'user' | 'assistant'; content: string }>;
	text: string;
	includeEventContext?: boolean;
	systemPromptExtra?: string;
}): AiChatMessage[] {
	const includeContext = input.includeEventContext !== false;
	const messages: AiChatMessage[] = [
		{
			role: 'system',
			content: buildSystemPrompt(input.snapshot, input.index, {
				includeEventContext: includeContext,
				systemPromptExtra: input.systemPromptExtra
			})
		}
	];
	if (includeContext && input.actorDetails.length > 0) {
		messages.push({
			role: 'system',
			content: `## 相关角色\n${input.actorDetails.join('\n')}`
		});
	}
	messages.push({ role: 'system', content: buildProposalRules() });
	for (const item of input.history.slice(-6)) {
		messages.push({ role: item.role, content: item.content });
	}
	messages.push({ role: 'user', content: input.text });
	return messages;
}
