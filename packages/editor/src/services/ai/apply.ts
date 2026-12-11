import { Command } from '@app/commands/command-object.ts';
import { removeTextTags } from '@app/composables/useCommandParse.ts';
import { describeCommandStructures } from './command-structure.ts';
import { correctCommandSelection, selectionErrorOf } from './command-selection.ts';
import { resolveScopeReferences } from './scopes.ts';
import { toCommandData } from './proposal.ts';
import type { CommandProposal, ProposalCommand } from './types.ts';

export interface CommandListLike {
	insertCommandsAt(anchor: number, commands: unknown[], position?: 'before' | 'after'): number[];
	selectAll?: () => void;
	select?: (start: number, end?: number) => void;
	delete?: () => void;
	analyzeVariables?: () => void;
	undo?: () => void;
}

export interface ApplyOptions {
	list: CommandListLike | null;
	eventId: string;
	rev: string;
	lineCount: number;
}

export type ApplyOutcome =
	| { ok: true; range: number[] }
	| {
			ok: false;
			code: 'no-list' | 'conflict' | 'wrong-event' | 'empty' | 'invalid';
			message: string;
	  };

export interface ProposalPreviewLine {
	id: string;
	text: string;
	empty: boolean;
	depth: number;
}

interface SchemaLike {
	parse(data: Record<string, unknown>): unknown;
}

const baseCommandId = (id: string): string => (id.startsWith('!') ? id.slice(1) : id);

const contentTagOf = (value: unknown): string | null => {
	if (value === null || typeof value !== 'object') return null;
	const variable = value as { type?: unknown; key?: unknown };
	if (typeof variable.key !== 'string' || variable.key.length === 0) return null;
	if (variable.type === 'local') return `<local:${variable.key}>`;
	if (variable.type === 'global') return `<global:${variable.key}>`;
	return null;
};

const normalizeProposalCommands = (commands: ProposalCommand[]): ProposalCommand[] =>
	commands.map((command) => {
		const id = baseCommandId(command.id);
		let params = command.params;
		if ((id === 'setText' || id === 'setButton') && Array.isArray(params.properties)) {
			params = {
				...params,
				properties: (params.properties as Array<Record<string, unknown>>).map(
					(property) => {
						if (!property || property.key !== 'content') return property;
						const tag = contentTagOf(property.value);
						return tag ? { key: property.key, value: tag } : property;
					}
				)
			};
		}
		const children = Array.isArray(command.commands)
			? normalizeProposalCommands(command.commands)
			: undefined;
		return {
			...command,
			params,
			...(children ? { commands: children } : {})
		};
	});

const schemaOf = (id: string): SchemaLike | undefined =>
	(Command.cases as unknown as Record<string, SchemaLike>)[baseCommandId(id)];

const isMeaningfulValue = (value: unknown, key: string): boolean => {
	if (typeof value === 'string') return key !== 'type' && value.trim().length > 0;
	if (typeof value === 'number' || typeof value === 'boolean') return true;
	if (Array.isArray(value)) return value.some((item) => isMeaningfulValue(item, ''));
	if (value !== null && typeof value === 'object') {
		return Object.entries(value as Record<string, unknown>).some(([childKey, child]) =>
			isMeaningfulValue(child, childKey)
		);
	}
	return false;
};

const hasMeaningfulParams = (params: Record<string, unknown> | undefined): boolean =>
	isMeaningfulValue(params ?? {}, '');

const renderTextOf = (schema: SchemaLike, params: Record<string, unknown>): string => {
	const contents = schema.parse(params ?? {});
	const parseTextTags = Command.parseTextTags;
	if (typeof parseTextTags !== 'function') return '';
	const tagged = parseTextTags(contents as never) as Array<{ text?: string }> | undefined;
	if (!Array.isArray(tagged)) return '';
	const text = tagged.map((content) => content?.text ?? '').join('');
	return removeTextTags(text).replace(/\s+/g, ' ').trim();
};

const parseErrorOf = (command: ProposalCommand): string | null => {
	const schema = schemaOf(command.id);
	if (!schema) return `未知指令：${command.id}`;
	if (!hasMeaningfulParams(command.params)) return '参数为空或只有占位值';
	const previous = Command.currentCommand;
	Command.currentCommand = { id: command.id, params: command.params };
	try {
		schema.parse(command.params ?? {});
	} catch (error) {
		return (error as Error)?.message || '参数结构不正确';
	} finally {
		Command.currentCommand = previous;
	}
	return null;
};

const referenceErrorOf = (value: unknown): string | null => {
	if (value === null || typeof value !== 'object') return null;
	const type = (value as { type?: unknown }).type;
	if (type === 'local' || type === 'global') {
		const key = (value as { key?: unknown }).key;
		if (typeof key !== 'string' || key.trim() === '') {
			return `{type:"${type}"} 变量引用缺少 key`;
		}
	}
	if (type === 'by-id') {
		const presetId = (value as { presetId?: unknown }).presetId;
		if (typeof presetId !== 'string' || presetId.trim() === '') {
			return '元素引用缺少 presetId';
		}
	}
	return null;
};

const TEXT_PROPERTY_KEYS = new Set([
	'content',
	'size',
	'lineSpacing',
	'letterSpacing',
	'color',
	'font',
	'effect',
	'blend'
]);

const semanticErrorOf = (command: ProposalCommand): string | null => {
	const params = command.params ?? {};
	const id = baseCommandId(command.id);
	if (id === 'setText') {
		const elementError = referenceErrorOf(params.element);
		if (elementError) return elementError;
		const properties = params.properties;
		if (!Array.isArray(properties) || properties.length === 0) {
			return 'setText 的 properties 不能为空';
		}
		for (const property of properties as Array<{ key?: unknown; value?: unknown }>) {
			if (property === null || typeof property !== 'object') {
				return 'properties 的元素必须是 {key, value}';
			}
			const key = property.key;
			if (typeof key !== 'string' || !TEXT_PROPERTY_KEYS.has(key)) {
				return `setText 属性 key "${String(key)}" 无效；文本内容请使用 content`;
			}
			if (!('value' in property)) {
				return `setText 属性 ${key} 缺少 value`;
			}
			const value = property.value;
			if (key === 'content' && value !== null && typeof value !== 'string') {
				return 'content 必须是文本字符串；变量请写 <local:变量名> 或 <global:变量id>';
			}
			if (
				value !== null &&
				typeof value === 'object' &&
				(value as { type?: unknown }).type === 'variable'
			) {
				return '属性值不能使用 {type:"variable"}；引用本地变量请用 {type:"local",key:"..."}';
			}
			const valueError = referenceErrorOf(value);
			if (valueError) return `属性值${valueError}`;
		}
	}
	if (id === 'setString') {
		const variable = params.variable;
		if (
			variable !== null &&
			typeof variable === 'object' &&
			(variable as { type?: unknown }).type === 'variable'
		) {
			return 'variable 不能使用 {type:"variable"}；本地变量请用 {type:"local",key:"..."}';
		}
		const variableError = referenceErrorOf(variable);
		if (variableError) return variableError;
		const operand = params.operand;
		if (operand === null || typeof operand !== 'object') {
			return '缺少 operand 对象';
		}
		const operandType = (operand as { type?: unknown }).type;
		if (typeof operandType !== 'string' || operandType.length === 0) {
			return 'operand 缺少 type';
		}
		if (
			operandType === 'script' &&
			typeof (operand as { script?: unknown }).script !== 'string'
		) {
			return 'script 类型的 operand 必须是 {type:"script",script:"..."}';
		}
		if (operandType === 'constant' && (operand as { value?: unknown }).value === undefined) {
			return 'constant 类型的 operand 缺少 value';
		}
		if (operandType === 'variable') {
			const operandError = referenceErrorOf((operand as { variable?: unknown }).variable);
			if (operandError) return `operand.${operandError}`;
		}
	}
	return null;
};

export function validateProposalCommands(
	commands: ProposalCommand[],
	prefix = 'commands'
): string[] {
	const errors: string[] = [];
	const structureHints = describeCommandStructures();
	commands.forEach((command, index) => {
		const path = `${prefix}[${index}]`;
		const error = parseErrorOf(command);
		if (error) {
			const hint = structureHints.get(baseCommandId(command.id));
			errors.push(`${path}（${command.id}）：${error}${hint ? `；${hint}` : ''}`);
		}
		const semantic = semanticErrorOf(command);
		if (semantic) errors.push(`${path}（${command.id}）：${semantic}`);
		const selection = selectionErrorOf(command);
		if (selection) errors.push(`${path}（${command.id}）：${selection}`);
		if (Array.isArray(command.commands)) {
			errors.push(...validateProposalCommands(command.commands, `${path}.commands`));
		}
	});
	return errors;
}

export function previewProposalCommands(
	commands: ProposalCommand[],
	depth = 0
): ProposalPreviewLine[] {
	const canRender = typeof Command.parseTextTags === 'function';
	const lines: ProposalPreviewLine[] = [];
	for (const command of commands) {
		const schema = schemaOf(command.id);
		let text = '';
		if (schema && canRender) {
			const previous = Command.currentCommand;
			Command.currentCommand = { id: command.id, params: command.params };
			try {
				text = renderTextOf(schema, command.params ?? {});
			} catch {
				text = '';
			} finally {
				Command.currentCommand = previous;
			}
		}
		if (!text) {
			try {
				const summary = JSON.stringify(command.params ?? {});
				text = summary.length > 100 ? `${summary.slice(0, 97)}...` : summary;
			} catch {
				text = '';
			}
		}
		lines.push({ id: command.id, text, empty: false, depth });
		if (Array.isArray(command.commands)) {
			lines.push(...previewProposalCommands(command.commands, depth + 1));
		}
	}
	return lines;
}

export function containsScriptCommands(commands: ProposalCommand[]): boolean {
	return commands.some(
		(command) =>
			baseCommandId(command.id) === 'script' ||
			(Array.isArray(command.commands) && containsScriptCommands(command.commands))
	);
}

export function isScriptOnly(commands: ProposalCommand[]): boolean {
	return (
		commands.length > 0 && commands.every((command) => baseCommandId(command.id) === 'script')
	);
}

export function applyProposal(proposal: CommandProposal, options: ApplyOptions): ApplyOutcome {
	if (!options.list) {
		return { ok: false, code: 'no-list', message: '命令列表未就绪' };
	}
	if (proposal.eventId !== options.eventId) {
		return { ok: false, code: 'wrong-event', message: '提案属于其他事件' };
	}
	if (proposal.rev !== options.rev) {
		return { ok: false, code: 'conflict', message: '事件已在提问后被修改' };
	}
	const action = proposal.action ?? 'insert';
	if (action === 'clear') {
		if (
			typeof options.list.selectAll !== 'function' ||
			typeof options.list.delete !== 'function'
		) {
			return { ok: false, code: 'invalid', message: '当前命令列表不支持清空操作' };
		}
		try {
			options.list.selectAll();
			options.list.delete();
		} catch (error) {
			options.list.undo?.();
			return {
				ok: false,
				code: 'invalid',
				message: `清空失败：${(error as Error)?.message ?? '未知错误'}`
			};
		}
		return { ok: true, range: [0, 0] };
	}
	if (action === 'delete' || action === 'replace') {
		const range = proposal.range;
		if (!range) {
			return { ok: false, code: 'invalid', message: '删除/替换操作缺少 range' };
		}
		if (range.start < 1 || range.end < range.start || range.end > options.lineCount) {
			return {
				ok: false,
				code: 'invalid',
				message: `range 超出当前事件行数（1-${options.lineCount}）`
			};
		}
		if (
			typeof options.list.select !== 'function' ||
			typeof options.list.delete !== 'function'
		) {
			return { ok: false, code: 'invalid', message: '当前命令列表不支持删除操作' };
		}
		const startIndex = range.start - 1;
		const endIndex = range.end - 1;
		try {
			options.list.select(startIndex, endIndex);
			options.list.delete();
		} catch (error) {
			options.list.undo?.();
			return {
				ok: false,
				code: 'invalid',
				message: `删除失败：${(error as Error)?.message ?? '未知错误'}`
			};
		}
		if (action === 'delete') return { ok: true, range: [startIndex, endIndex] };
	}
	const scope = resolveScopeReferences(proposal.commands);
	if (scope.errors.length > 0) {
		return {
			ok: false,
			code: 'invalid',
			message: `作用域引用无法解析：${scope.errors[0]}`
		};
	}
	const commands = normalizeProposalCommands(correctCommandSelection(scope.commands));
	try {
		options.list.analyzeVariables?.();
	} catch {
		// 变量分析失败不阻断校验：命令自身解析仍会给出结构错误
	}
	const errors = validateProposalCommands(commands);
	if (errors.length > 0) {
		return {
			ok: false,
			code: 'invalid',
			message: `AI 生成的指令不可用：${errors[0]}`
		};
	}
	const actionRange = action === 'replace' ? proposal.range : undefined;
	const lastLine = Math.max(0, options.lineCount - 1);
	const anchor = actionRange
		? Math.min(actionRange.start - 1, lastLine)
		: proposal.targetLine > 0
			? Math.min(proposal.targetLine - 1, lastLine)
			: lastLine;
	let range: number[] = [];
	try {
		range = options.list.insertCommandsAt(anchor, toCommandData(commands), 'after');
	} catch (error) {
		options.list.undo?.();
		return {
			ok: false,
			code: 'invalid',
			message: `插入失败：${(error as Error)?.message ?? '未知错误'}`
		};
	}
	if (!Array.isArray(range) || range.length === 0) {
		return { ok: false, code: 'empty', message: '插入位置不可用' };
	}
	return { ok: true, range };
}
