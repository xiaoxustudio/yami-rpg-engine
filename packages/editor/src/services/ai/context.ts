import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { parseEventType } from '@app/composables/useCommandParse.ts';
import { getEditorStore } from '@app/stores/editor';
import { read } from '@app/utils/element-utils';
import type { EventScriptSnapshot, ScriptLine } from './types.ts';

const MAX_LINES = 400;

interface CommandDataSource {
	id?: string;
	params?: Record<string, unknown>;
	commands?: CommandDataSource[];
	folded?: boolean;
}

interface CommandListSource {
	read(): unknown;
	readRows(): Array<{ index: number; text: string; indent: number; folded: boolean }>;
}

const commandListOf = (): CommandListSource | null => {
	const list = EventEditor.commandList as unknown as CommandListSource | null | undefined;
	if (!list || typeof list.readRows !== 'function') return null;
	return list;
};

export function getActiveEventItem(): EventListItem | null {
	if (!EventEditor.list) return null;
	const item = read(EventEditor.list as never) as EventListItem | null | undefined;
	return item ?? null;
}

export function getProjectName(): string {
	const config = getEditorStore().config as
		| { project?: string; projectPath?: string }
		| null
		| undefined;
	if (!config) return '';
	const name = (config.project ?? '').trim();
	if (name) return name;
	const path = (config.projectPath ?? '').trim();
	if (!path) return '';
	const match = /[^\\/]+$/.exec(path);
	return match ? match[0] : '';
}

export function countVisibleLines(): number {
	const list = commandListOf();
	if (!list) return 0;
	try {
		return list.readRows().length;
	} catch {
		return 0;
	}
}

const plainValue = (value: unknown): unknown => {
	try {
		return JSON.parse(JSON.stringify(value ?? null));
	} catch {
		return String(value);
	}
};

const stripCommands = (commands: unknown): unknown => {
	if (!Array.isArray(commands)) return [];
	return (commands as CommandDataSource[]).map((command) => {
		const stripped: Record<string, unknown> = {
			id: command?.id ?? '',
			params: plainValue(command?.params ?? {})
		};
		if (command?.folded) stripped.folded = true;
		if (Array.isArray(command?.commands)) {
			stripped.commands = stripCommands(command!.commands);
		}
		return stripped;
	});
};

const hashOf = (text: string): string => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
};

const displayName = (item: EventListItem): string => {
	const name = typeof item.name === 'string' ? item.name : '';
	return name.endsWith('*') ? name.slice(0, -1) : name;
};

const displayType = (item: EventListItem): string => {
	const filter = typeof item.filter === 'string' ? item.filter : '';
	const type = typeof item.type === 'string' ? item.type : '';
	if (!type) return '';
	try {
		return parseEventType(`${filter}-event`, type);
	} catch {
		return type;
	}
};

export function buildScriptSnapshot(item: EventListItem): EventScriptSnapshot {
	const list = commandListOf();
	const rows = list ? list.readRows() : [];
	const lines: ScriptLine[] = rows.map((row) => ({
		line: row.index + 1,
		text: row.text,
		indent: row.indent,
		folded: row.folded
	}));
	return {
		eventId: item.id ?? '',
		name: displayName(item),
		filter: item.filter ?? 'local',
		type: displayType(item),
		enabled: item.event?.enabled !== false,
		rev: hashOf(JSON.stringify(stripCommands(item.commands))),
		lineCount: lines.length,
		lines: lines.slice(0, MAX_LINES),
		truncated: lines.length > MAX_LINES
	};
}

export function formatScript(snapshot: EventScriptSnapshot): string {
	const header = [
		`事件：${snapshot.name}（id: ${snapshot.eventId}）`,
		`类型：${snapshot.type || '普通事件'}`,
		`行数：${snapshot.lineCount}`
	].join('\n');
	const body = snapshot.lines
		.map((line) => {
			const indent = '　'.repeat(Math.max(0, line.indent));
			const suffix = line.folded ? '（折叠块）' : '';
			return `${line.line}\t${indent}${line.text || '（空行）'}${suffix}`;
		})
		.join('\n');
	return `${header}\n${body}${snapshot.truncated ? '\n（后续行已截断）' : ''}`;
}
