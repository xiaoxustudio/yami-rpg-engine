import { getYamiI18n } from '@app/i18n';
import type { AiChatMessage } from '@app/services/ipc/ai-api.ts';
import { formatCommandStructures } from './command-structure.ts';
import { formatElementCommandGuide, currentElementClass } from './command-selection.ts';
import {
	formatEditorState,
	formatProjectFiles,
	formatScript,
	formatSelectedCommand,
	getActiveTabId
} from './context.ts';
import type { EventScriptSnapshot, ProjectIndex } from './types.ts';

export interface PromptOptions {
	includeContext?: boolean;
	systemPromptExtra?: string;
	commandSamples?: string;
	projectSamples?: string;
	guidContext?: string;
	resourceContext?: string;
	contextIndexContext?: string;
}

const answerLanguage = (): string => {
	const locale = String(getYamiI18n().global.locale.value ?? 'zh-CN');
	return locale.toLowerCase().startsWith('en') ? 'English' : '简体中文';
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
	const assets = index.assets ?? [];
	if (assets.length > 0) {
		parts.push(
			[
				'## 项目资产（type | id | name | path）',
				...assets.map(
					(asset) => `${asset.type} | ${asset.id} | ${asset.name} | ${asset.path}`
				)
			].join('\n')
		);
	}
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

const contextDisabledProjectBlock = (): string =>
	[
		'## 上下文外发已关闭',
		'（用户已关闭「允许外发事件内容」，未提供项目清单、项目文件索引、事件正文与角色详情；请只根据用户描述回答，不要猜测具体内容）'
	].join('\n');

const noEventBlock = (): string =>
	[
		'## 当前没有打开事件',
		'- 用户没有打开事件窗口，或事件窗口中没有选中事件；不要引用行号，也不要输出 yami-commands 提案。',
		'- 可以回答项目问题、读取项目文件、提出项目数据操作；如果用户要编写或修改事件指令，请提示用户先打开事件窗口并选中事件。'
	].join('\n');

const commonRules = (): string =>
	[
		'## 规则',
		'1. 只能依据给出的项目上下文、文件内容和当前事件回答；不确定时直接说明，不要编造项目内容、指令 id、参数取值或行号。',
		'2. 需要读取项目文件时，先输出 yami-query 让编辑器读取，不要假想文件内容。',
		'3. 你只能提出建议；写入由用户确认后由编辑器执行。'
	].join('\n');

const eventRules = (): string =>
	[
		'## 事件规则',
		'1. 引用具体行时使用 [[line:行号]] 标记，行号必须来自当前事件的行号。',
		'2. 行号以“执行内容”左侧行号槽为准；折叠块只占一行，内部指令不可按行号引用。',
		'3. 新建指令时只能使用下方“指令参数结构（自动解析）”中的 id；id 前的 ! 表示禁用，新建时不要带 !，除非用户明确要求禁用；参数必须是 JSON 值；子指令放进 commands 数组。',
		'4. params 必须与自动解析出的结构或真实运行参数示例一致；不要臆造嵌套字段名。变量引用只使用 {type:"local",key:"..."} 或 {type:"global",key:"..."}，不要写 {type:"variable",...}；setText 的 content 是纯文本字符串，引用变量写成 <local:变量名> 或 <global:变量id>，不要用对象。',
		'5. 不要输出空字符串、空数组、{ "type": "trigger" } 这类占位参数；没有具体取值时先向用户说明需要确认的信息，不要输出提案。',
		'6. 指令选择：优先用内置指令组织流程；script 可以与内置指令配合使用（例如内置循环/变量指令负责流程，script 负责表达式或字符串拼接），不要把整段逻辑都写进一个 script；仅当某一步无法用内置指令表达时才单独使用 script，并说明原因。',
		'7. 你只能提出建议；写入由用户点击“插入”或开启“自动插入”后由编辑器执行。'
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

const projectActionsBlock = (): string =>
	[
		'## 项目数据操作',
		'- 需要新建/修改/重命名/删除项目数据时，在回答末尾追加一个 ```yami-project 代码块，内容为 JSON：',
		'  {"ops":[{"op":"entity.create","type":"actor","name":"NPC 商人","dir":"Assets/角色","fields":{"speed":4}},{"op":"entity.update","type":"actor","id":"项目资产里出现的 id","patch":{"speed":5},"attributes":[{"key":"属性id","value":10}]},{"op":"entity.rename","type":"event","id":"...","name":"新名字"},{"op":"entity.delete","type":"item","id":"..."}]}',
		'- type 只能是 actor/skill/item/equipment/state/trigger/event；update/rename/delete 的 id 必须来自下方“项目资产”列表（也可从文件名中 16 位十六进制段识别）。',
		'- create 的 name 是新文件名（不含扩展名和 GUID）；dir 省略时使用当前目录；fields 只能覆盖该类型默认数据中已有的字段。',
		'- update 前先用 yami-query 读取目标文件；patch 的字段必须已存在于目标数据中，不要新增未知字段。',
		'- attributes 是对象属性值列表，key 使用 Data/attribute.json 里对应类型分组下属性项的 id；可先用 yami-query 读取该文件确认 key 和类型，value 类型必须匹配。',
		'- 对象属性（F6）的增删改用：{"op":"attribute.create","group":"actor","key":"level","name":"等级","type":"number"}、{"op":"attribute.update","id":"...","patch":{"name":"新名称"}}、{"op":"attribute.delete","id":"..."}；group 取 Data/attribute.json 的 settings 键（actor/skill/state/item/equipment/element），type 只能是 boolean/number/string/enum，enum 类型需要 enum。',
		'- 场景/UI 对象的增删改用：{"op":"object.create","assetType":"scene","assetId":"场景 id","class":"actor","x":10,"y":8}、{"op":"object.update","assetType":"ui","assetId":"界面 id","presetId":"对象 presetId","patch":{"transform":{"x":10}}}、{"op":"object.delete","assetType":"scene","assetId":"...","presetId":"..."}。',
		'- 场景对象 class 支持 actor/region/light/animation/particle/parallax/tilemap/folder；UI 元素 class 支持 image/text/textBox/dialogBox/progressBar/button/animation/video/window/container/reference。',
		'- 场景/UI 对象操作前先用 yami-query 读取对应的 .scene/.ui 文件，确认 presetId、class 和已有字段；patch 的字段路径必须已存在（支持 transform.x 这种点路径）。执行时会自动打开对应场景/UI，以便刷新和撤销。',
		'- 事件指令（包含 commands 字段）不能通过 yami-project 修改，必须使用 yami-commands 提案。',
		'- 删除会进入系统回收站，执行前会显示确认卡片；一次最多 10 个操作。',
		'- 如果需要你先关闭某个窗口（例如事件窗口或对象属性窗口），编辑器会暂停并询问你；同意后会等你操作完成再继续，拒绝则停止剩余操作。',
		'- 操作只有在用户点击执行后才会生效；不要在回答里声称已经完成。'
	].join('\n');

export function buildSystemPrompt(
	snapshot: EventScriptSnapshot | null,
	index: ProjectIndex,
	options: PromptOptions = {}
): string {
	const includeContext = options.includeContext !== false;
	const extra = (options.systemPromptExtra ?? '').trim();
	const parts = [
		snapshot
			? '你是《Yami RPG Editor》的 AI 助手，帮助用户读懂当前事件与项目、回答问题、起草事件指令，并在用户确认后修改项目数据。'
			: '你是《Yami RPG Editor》的 AI 助手，帮助用户读懂项目、回答问题，并在用户确认后修改项目数据。当前没有打开的事件。',
		`回答语言：${answerLanguage()}。`,
		commonRules(),
		scopeBlock(),
		fileBlock(),
		projectActionsBlock()
	];
	if (snapshot) {
		parts.push(eventRules());
		parts.push(formatCommandStructures());
		parts.push(formatElementCommandGuide());
		parts.push(actionBlock());
	}
	if (includeContext) {
		parts.push(['## 当前项目', indexBlock(index)].join('\n'));
		if (snapshot) {
			parts.push(['## 当前事件', formatScript(snapshot)].join('\n'));
			const selectedCommand = formatSelectedCommand();
			if (selectedCommand) {
				parts.push(['## 当前选中指令', selectedCommand].join('\n'));
			}
		} else {
			parts.push(noEventBlock());
		}
		const activeTab = getActiveTabId();
		if (activeTab) {
			parts.push(['## 当前打开标签页', activeTab].join('\n'));
		}
		parts.push(['## 编辑器状态', formatEditorState()].join('\n'));
		const elementClass = currentElementClass();
		if (elementClass) {
			parts.push(['## 当前选中元素类型', elementClass].join('\n'));
		}
		if (options.guidContext) {
			parts.push(options.guidContext);
		}
		if (options.resourceContext) {
			parts.push(options.resourceContext);
		}
		if (options.contextIndexContext) {
			parts.push(options.contextIndexContext);
		}
		parts.push(['## 项目文件索引', formatProjectFiles()].join('\n'));
		if (snapshot && options.commandSamples) {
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
		parts.push(snapshot ? contextDisabledBlock(snapshot) : contextDisabledProjectBlock());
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
	snapshot: EventScriptSnapshot | null;
	index: ProjectIndex;
	actorDetails: string[];
	history: Array<{ role: 'user' | 'assistant'; content: string }>;
	text: string;
	includeContext?: boolean;
	systemPromptExtra?: string;
	commandSamples?: string;
	projectSamples?: string;
	guidContext?: string;
	resourceContext?: string;
	contextIndexContext?: string;
	systemHint?: string;
}): AiChatMessage[] {
	const includeContext = input.includeContext !== false;
	const messages: AiChatMessage[] = [
		{
			role: 'system',
			content: buildSystemPrompt(input.snapshot, input.index, {
				includeContext,
				systemPromptExtra: input.systemPromptExtra,
				commandSamples: input.commandSamples,
				projectSamples: input.projectSamples,
				guidContext: input.guidContext,
				resourceContext: input.resourceContext,
				contextIndexContext: input.contextIndexContext
			})
		}
	];
	if (includeContext && input.actorDetails.length > 0) {
		messages.push({
			role: 'system',
			content: `## 相关角色\n${input.actorDetails.join('\n')}`
		});
	}
	if (input.snapshot) {
		messages.push({ role: 'system', content: buildProposalRules() });
	}
	if (input.systemHint) {
		messages.push({ role: 'system', content: `## 上一次生成被拒绝\n${input.systemHint}` });
	}
	for (const item of input.history.slice(-6)) {
		messages.push({ role: item.role, content: item.content });
	}
	messages.push({ role: 'user', content: input.text });
	return messages;
}
