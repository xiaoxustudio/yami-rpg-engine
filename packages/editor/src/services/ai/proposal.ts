import { Command } from '@app/commands/command-object.ts';
import type {
	CommandProposal,
	EventScriptSnapshot,
	ProposalAction,
	ProposalCommand,
	ProposalRange
} from './types.ts';

const BLOCK_RE = /```yami-commands\s*([\s\S]*?)```/i;
const MAX_DEPTH = 5;
const MAX_COMMANDS = 100;

interface SchemaLike {
	fields?: Array<{ key?: string; required?: boolean }>;
}

const schemaOf = (id: string): SchemaLike | undefined =>
	(Command.cases as unknown as Record<string, SchemaLike>)[id];

interface Counter {
	count: number;
}

const validateCommand = (
	value: unknown,
	depth: number,
	path: string,
	errors: string[],
	counter: Counter
): ProposalCommand | null => {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		errors.push(`${path} 不是指令对象`);
		return null;
	}
	const raw = value as { id?: unknown; params?: unknown; commands?: unknown };
	if (typeof raw.id !== 'string' || raw.id.length === 0) {
		errors.push(`${path}.id 缺失`);
		return null;
	}
	const schema = schemaOf(raw.id.startsWith('!') ? raw.id.slice(1) : raw.id);
	if (!schema) {
		errors.push(`${path}.id 未知指令：${raw.id}`);
		return null;
	}
	counter.count += 1;
	if (counter.count > MAX_COMMANDS) {
		errors.push(`指令数量超过上限 ${MAX_COMMANDS}`);
		return null;
	}
	const params = raw.params === undefined ? {} : raw.params;
	if (!params || typeof params !== 'object' || Array.isArray(params)) {
		errors.push(`${path}.params 必须是对象`);
		return null;
	}
	for (const field of schema.fields ?? []) {
		const key = field?.key;
		if (field?.required && typeof key === 'string') {
			if ((params as Record<string, unknown>)[key] === undefined) {
				errors.push(`${path}.params.${key} 缺少必填参数`);
			}
		}
	}
	const command: ProposalCommand = {
		id: raw.id,
		params: params as Record<string, unknown>
	};
	if (raw.commands !== undefined) {
		if (depth >= MAX_DEPTH) {
			errors.push(`${path}.commands 超过嵌套上限 ${MAX_DEPTH}`);
			return null;
		}
		if (!Array.isArray(raw.commands)) {
			errors.push(`${path}.commands 必须是数组`);
			return null;
		}
		const children: ProposalCommand[] = [];
		for (let i = 0; i < raw.commands.length; i++) {
			const child = validateCommand(
				raw.commands[i],
				depth + 1,
				`${path}.commands[${i}]`,
				errors,
				counter
			);
			if (!child) return null;
			children.push(child);
		}
		command.commands = children;
	}
	return command;
};

export interface ProposalParseResult {
	body: string;
	proposal: CommandProposal | null;
	errors: string[];
}

export function parseProposal(text: string, snapshot: EventScriptSnapshot): ProposalParseResult {
	const match = BLOCK_RE.exec(text);
	if (!match) return { body: text.trim(), proposal: null, errors: [] };
	const body = text.replace(match[0], '').trim();
	let json: unknown;
	try {
		json = JSON.parse(match[1].trim());
	} catch {
		return { body, proposal: null, errors: ['提案不是合法的 JSON'] };
	}
	if (!json || typeof json !== 'object' || Array.isArray(json)) {
		return { body, proposal: null, errors: ['提案必须是 JSON 对象'] };
	}
	const payload = json as {
		action?: unknown;
		targetLine?: unknown;
		commands?: unknown;
		range?: unknown;
	};
	const action = (
		typeof payload.action === 'string' ? payload.action : 'insert'
	) as ProposalAction;
	if (!['insert', 'replace', 'delete', 'clear'].includes(action)) {
		return { body, proposal: null, errors: [`未知的提案动作：${action}`] };
	}
	const needsCommands = action === 'insert' || action === 'replace';
	const commands: ProposalCommand[] = [];
	if (needsCommands) {
		if (!Array.isArray(payload.commands) || payload.commands.length === 0) {
			return { body, proposal: null, errors: ['提案缺少 commands 数组'] };
		}
		const errors: string[] = [];
		const counter: Counter = { count: 0 };
		for (let i = 0; i < payload.commands.length; i++) {
			const command = validateCommand(
				payload.commands[i],
				1,
				`commands[${i}]`,
				errors,
				counter
			);
			if (!command) return { body, proposal: null, errors };
			commands.push(command);
		}
		if (errors.length > 0) return { body, proposal: null, errors };
	}
	const errors: string[] = [];
	let range: ProposalRange | undefined;
	if (action === 'delete' || action === 'replace') {
		const raw = payload.range as { start?: unknown; end?: unknown } | undefined;
		const start = Number(raw?.start);
		const end = Number(raw?.end);
		if (!Number.isInteger(start) || !Number.isInteger(end)) {
			return { body, proposal: null, errors: ['range.start/range.end 必须是整数'] };
		}
		if (start < 1 || end < start || end > snapshot.lineCount) {
			return {
				body,
				proposal: null,
				errors: [`range 超出当前事件行数（1-${snapshot.lineCount}）`]
			};
		}
		range = { start, end };
	}
	let targetLine = -1;
	if (action === 'insert' && payload.targetLine !== undefined) {
		const num = Number(payload.targetLine);
		if (!Number.isFinite(num)) {
			errors.push('targetLine 必须是数字');
			return { body, proposal: null, errors };
		}
		targetLine = Math.max(-1, Math.min(Math.trunc(num), snapshot.lineCount));
	}
	return {
		body,
		proposal: {
			eventId: snapshot.eventId,
			rev: snapshot.rev,
			targetLine,
			commands,
			warnings: [],
			action,
			range
		},
		errors
	};
}

export function toCommandData(
	commands: ProposalCommand[]
): Array<{ id: string; params: Record<string, unknown>; commands?: unknown[] }> {
	return commands.map((command) => {
		const data: { id: string; params: Record<string, unknown>; commands?: unknown[] } = {
			id: command.id,
			params: command.params
		};
		if (Array.isArray(command.commands) && command.commands.length > 0) {
			data.commands = toCommandData(command.commands);
		}
		return data;
	});
}
