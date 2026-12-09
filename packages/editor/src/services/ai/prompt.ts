import { Command } from '@app/commands/command-object.ts';
import { getYamiI18n } from '@app/i18n';
import type { AiChatMessage } from '@app/services/ipc/ai-api.ts';
import {
	formatEditorState,
	formatProjectFiles,
	formatScript,
	formatSelectedCommand,
	getActiveTabId
} from './context.ts';
import type { EventScriptSnapshot, ProjectIndex } from './types.ts';

interface CommandSchemaLike {
	name?: string;
	fields?: Array<{ key?: string; required?: boolean }>;
}

export interface PromptOptions {
	includeEventContext?: boolean;
	systemPromptExtra?: string;
	commandSamples?: string;
	projectSamples?: string;
}

const answerLanguage = (): string => {
	const locale = String(getYamiI18n().global.locale.value ?? 'zh-CN');
	return locale.toLowerCase().startsWith('en') ? 'English' : '简体中文';
};

const CATALOG_PARAMS: Record<string, string> = {
	setString: 'variable, operation, operand',
	setText: 'element, properties',
	script: 'script',
	comment: 'comment',
	callEvent: 'type, eventId'
};

const catalogLines = (): string => {
	const cases = Command.cases as unknown as Record<string, CommandSchemaLike>;
	const lines: string[] = [];
	for (const [id, schema] of Object.entries(cases)) {
		const override = CATALOG_PARAMS[id];
		if (override) {
			lines.push(`${id}: ${override}`);
			continue;
		}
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
		'5. params 必须与该指令在编辑器中的实际数据结构一致；可参考下方的参数示例，不要臆造嵌套字段名，否则插入会被校验拒绝。',
		'6. 不要输出空字符串、空数组、{ "type": "trigger" } 这类占位参数；没有具体取值时先向用户说明需要确认的信息，不要输出提案。',
		'7. 指令选择：优先用内置指令组织流程；script 可以与内置指令配合使用（例如内置循环/变量指令负责流程，script 负责表达式或字符串拼接），不要把整段逻辑都写进一个 script；仅当某一步无法用内置指令表达时才单独使用 script，并说明原因。',
		'8. 你只能提出建议；写入由用户点击“插入”或开启“自动插入”后由编辑器执行。'
	].join('\n');

const paramHints = (): string =>
	[
		'## 高频指令参数结构（必须严格使用）',
		'- setString：{"variable":{"type":"local","key":"text"},"operation":"set","operand":{"type":"constant","value":"..."}}；operand 必须是对象，脚本取值用 {"type":"script","script":"..."}；不要使用 operandType/commonValue 等表单字段。',
		'- setText：文本内容字面量用 {"key":"content","value":"文本"}；引用变量用 {"key":"content","value":{"type":"local","key":"变量名"}}；properties 的元素必须是 {key,value}。',
		'- script：{"script":"..."}。',
		'- comment：{"comment":"..."}。',
		'- callEvent：{"type":"local","eventId":"..."} 或 {"type":"global","eventId":"..."}。',
		'- 变量引用只使用 {"type":"local","key":"..."} 或 {"type":"global","key":"..."}；不要写 {"type":"variable",...}，它不是有效的变量引用。'
	].join('\n');

const actionBlock = (): string =>
	[
		'## 提案动作',
		'- 默认插入：{"targetLine":行号,"commands":[...]}。',
		'- 清空当前事件全部指令：{"action":"clear","commands":[]}。',
		'- 删除指定行：{"action":"delete","range":{"start":起始行,"end":结束行}}。',
		'- 替换指定行：{"action":"replace","range":{"start":起始行,"end":结束行},"commands":[...]}。',
		'- range 行号以“执行内容”左侧行号为准；clear/delete 不需要 commands。',
		'- 用户要求清空、删除或替换时，必须使用对应 action，不要只输出插入提案。'
	].join('\n');

const fileBlock = (): string =>
	[
		'## 项目文件与编辑器状态',
		'- 下方“项目文件索引”列出项目内文件路径；需要读取文件内容时输出：```yami-query {"files":["相对路径"]}```，编辑器读取后会继续回答（一次最多 5 个文件，单文件 200KB）。',
		'- 需要新建/覆盖/删除文件时输出：```yami-files {"ops":[{"action":"write","path":"相对路径","content":"..."}]}``` 或 {"action":"delete","path":"..."}；编辑器会显示确认卡片，用户确认后才执行。',
		'- 文件路径必须相对项目根目录，不得使用绝对路径或 ../。',
		'- 修改事件指令仍使用 yami-commands 提案，不要用文件操作代替指令提案。'
	].join('\n');

const scopeBlock = (): string =>
	[
		'## 作用域引用',
		'- 语法：以 @ 开头、后接完整作用域名，必须作为参数的完整字符串值使用（例如 "@当前事件"），不能与其它文字拼接；名称按原文匹配，区分大小写。',
		'- 支持的作用域：',
		'  - @当前事件：当前打开的事件指令窗口中正在编辑的事件；解析为该事件的 id，用于事件引用字段（如 callEvent 的 eventId）。',
		'  - @当前选择指令：“执行内容”中当前选中的指令；解析为该指令的 id；行号与参数见“当前选中指令”上下文；修改选中指令时把 targetLine 设为该行号。',
		'  - @当前检查器对象：检查器当前选中对象；解析为该对象的 presetId，用于元素/对象引用字段（如 setText 的 element.presetId）。',
		'  - @当前打开标签页：编辑器当前激活的标签页文件；解析为该文件的 id。',
		'- 用法：作用域只替换 id 值，外层参数结构必须保持编辑器真实结构，例如：',
		'  {"id":"setText","params":{"element":{"type":"by-id","presetId":"@当前检查器对象"},"properties":[{"key":"content","value":{"type":"local","key":"text"}}]}}',
		'  {"id":"callEvent","params":{"type":"local","eventId":"@当前事件"}}',
		'- 无法识别的作用域（如 @未知对象）或当前不可用（未选中事件/对象）：编辑器会拒绝该提案并提示用户先选中对应内容；不要猜测替代 id，也不要为了使用作用域而改用 script。',
		'- 与“优先使用内置指令”一致：作用域只用于内置指令的参数；script 仍按“内置指令组织流程、script 配合其中一步”的规则使用。'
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
		scopeBlock(),
		paramHints(),
		actionBlock(),
		fileBlock(),
		['## 指令目录（id: 参数）', catalogLines()].join('\n')
	];
	if (includeContext) {
		parts.push(['## 当前项目', indexBlock(index)].join('\n'));
		parts.push(['## 当前事件', formatScript(snapshot)].join('\n'));
		const selectedCommand = formatSelectedCommand();
		if (selectedCommand) {
			parts.push(['## 当前选中指令', selectedCommand].join('\n'));
		}
		const activeTab = getActiveTabId();
		if (activeTab) {
			parts.push(['## 当前打开标签页', activeTab].join('\n'));
		}
		parts.push(['## 编辑器状态', formatEditorState()].join('\n'));
		parts.push(['## 项目文件索引', formatProjectFiles()].join('\n'));
		if (options.commandSamples) {
			parts.push(
				[
					'## 当前事件指令参数（参考结构）',
					options.commandSamples,
					'新指令的 params 必须按相同指令的既有结构填写；不确定时复用示例中的字段名。'
				].join('\n')
			);
		}
		if (options.projectSamples) {
			parts.push(
				[
					'## 项目中其他指令参数（参考结构）',
					options.projectSamples,
					'这些是当前项目里真实使用过的参数结构，优先按它们填写。'
				].join('\n')
			);
		}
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
	commandSamples?: string;
	projectSamples?: string;
	systemHint?: string;
}): AiChatMessage[] {
	const includeContext = input.includeEventContext !== false;
	const messages: AiChatMessage[] = [
		{
			role: 'system',
			content: buildSystemPrompt(input.snapshot, input.index, {
				includeEventContext: includeContext,
				systemPromptExtra: input.systemPromptExtra,
				commandSamples: input.commandSamples,
				projectSamples: input.projectSamples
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
	if (input.systemHint) {
		messages.push({ role: 'system', content: `## 上一次生成被拒绝\n${input.systemHint}` });
	}
	for (const item of input.history.slice(-6)) {
		messages.push({ role: item.role, content: item.content });
	}
	messages.push({ role: 'user', content: input.text });
	return messages;
}
