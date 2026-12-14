import { Command } from '@app/commands/command-object.ts';
import { EventEditor } from '@app/commands/event-editor.ts';
import { getActiveEventItem } from './context.ts';

interface FieldLike {
	key?: string;
	required?: boolean;
}

interface SchemaLike {
	name?: string;
	fields?: FieldLike[];
	customSave?: unknown;
	customParse?: unknown;
}

export interface CommandStructureEntry {
	id: string;
	fields: string[];
	customSave: boolean;
	example?: unknown;
}

const MAX_EXAMPLE_CHARS = 400;
const MAX_SCAN_COMMANDS = 4000;

const jsonSize = (value: unknown): number => {
	try {
		return JSON.stringify(value).length;
	} catch {
		return Number.MAX_SAFE_INTEGER;
	}
};

const collectFromCommands = (commands: unknown, samples: Map<string, unknown>): void => {
	if (!Array.isArray(commands)) return;
	for (const item of commands as Array<{ id?: string; params?: unknown; commands?: unknown }>) {
		if (samples.size > 400) return;
		const rawId = item?.id;
		const id = typeof rawId === 'string' && rawId.startsWith('!') ? rawId.slice(1) : rawId;
		const params = item?.params;
		if (
			typeof id === 'string' &&
			id.length > 0 &&
			params !== null &&
			typeof params === 'object' &&
			!samples.has(id) &&
			jsonSize(params) <= MAX_EXAMPLE_CHARS
		) {
			samples.set(id, params);
		}
		collectFromCommands(item?.commands, samples);
	}
};

export function collectCommandSamples(): Map<string, unknown> {
	const samples = new Map<string, unknown>();
	try {
		const item = getActiveEventItem();
		if (item) collectFromCommands(item.commands, samples);
	} catch {
		// 事件编辑器未就绪时只扫描项目数据
	}
	try {
		const getAll = EventEditor.getAllLocalEvents as
			| (() => Record<string, Array<{ commands?: unknown }>>)
			| null;
		if (typeof getAll === 'function') {
			let scanned = 0;
			for (const events of Object.values(getAll.call(EventEditor))) {
				for (const event of events) {
					collectFromCommands(event?.commands, samples);
					scanned += 1;
					if (scanned > MAX_SCAN_COMMANDS || samples.size > 400) break;
				}
				if (scanned > MAX_SCAN_COMMANDS || samples.size > 400) break;
			}
		}
	} catch {
		// 项目事件集合不完整时以已收集样例为准
	}
	return samples;
}

export function collectCommandStructures(): CommandStructureEntry[] {
	const samples = collectCommandSamples();
	const cases = Command.cases as unknown as Record<string, SchemaLike>;
	return Object.entries(cases)
		.map(([id, schema]) => ({
			id,
			fields: (schema?.fields ?? [])
				.map((field) => field?.key)
				.filter((key): key is string => typeof key === 'string'),
			customSave: typeof schema?.customSave === 'function',
			example: samples.get(id)
		}))
		.sort((a, b) => a.id.localeCompare(b.id));
}

const exampleText = (value: unknown): string => {
	try {
		const text = JSON.stringify(value);
		return text.length > MAX_EXAMPLE_CHARS
			? `${text.slice(0, MAX_EXAMPLE_CHARS - 3)}...`
			: text;
	} catch {
		return '';
	}
};

const variableTagOf = (value: unknown): string => {
	if (value === null || typeof value !== 'object') return '';
	const variable = value as { type?: unknown; key?: unknown };
	if (typeof variable.key !== 'string' || variable.key.length === 0) return '';
	if (variable.type === 'local') return `<local:${variable.key}>`;
	if (variable.type === 'global') return `<global:${variable.key}>`;
	return '';
};

const normalizeExample = (entry: CommandStructureEntry): unknown => {
	if (entry.id !== 'setText' || entry.example === null || typeof entry.example !== 'object') {
		return entry.example;
	}
	const example = entry.example as { properties?: unknown };
	if (!Array.isArray(example.properties)) return entry.example;
	const properties = example.properties.map((property) => {
		if (property === null || typeof property !== 'object') return property;
		const item = property as { key?: unknown; value?: unknown };
		if (item.key !== 'content') return property;
		const tag = variableTagOf(item.value);
		return tag ? { ...item, value: tag } : property;
	});
	return { ...example, properties };
};

const describeEntry = (entry: CommandStructureEntry): string => {
	const parts: string[] = [];
	const example = normalizeExample(entry);
	if (example !== undefined) {
		parts.push(`真实运行参数示例：${exampleText(example)}`);
		if (entry.customSave) {
			parts.push('该指令使用自定义保存，params 以示例为准，不要直接套用表单字段');
		}
	}
	if (!entry.customSave && entry.fields.length > 0) {
		parts.push(`参数：${entry.fields.join(', ')}`);
	}
	if (entry.customSave && entry.example === undefined) {
		parts.push(
			'自定义保存指令：params 结构不由表单字段决定，请参考项目中同类指令样例（当前暂无样例）'
		);
	}
	if (parts.length === 0) {
		parts.push('参数结构暂无样例，生成前请确认');
	}
	return parts.join('；');
};

export function formatCommandStructures(limit = 160): string {
	const entries = collectCommandStructures();
	const lines = [
		'## 指令参数结构（自动解析）',
		'以下结构由编辑器中的指令定义与项目内真实指令自动提取；params 必须与示例或字段一致，不要臆造嵌套字段。'
	];
	for (const entry of entries.slice(0, limit)) {
		lines.push(`- ${entry.id}：${describeEntry(entry)}`);
	}
	if (entries.length > limit) {
		lines.push(`（仅列出前 ${limit} 个指令定义）`);
	}
	return lines.join('\n');
}

export function describeCommandStructures(): Map<string, string> {
	const map = new Map<string, string>();
	for (const entry of collectCommandStructures()) {
		map.set(entry.id, describeEntry(entry));
	}
	return map;
}
