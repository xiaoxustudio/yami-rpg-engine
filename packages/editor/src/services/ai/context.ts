import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { parseEventType } from '@app/composables/useCommandParse.ts';
import { Data } from '@app/data/data-object.ts';
import { getEditorStore } from '@app/stores/editor';
import { Window } from '@app/tools/window-object.ts';
import { queryElementsByIds } from '@app/utils/dom';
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

export function getOpenEventItem(): EventListItem | null {
	const frame = typeof document === 'undefined' ? null : queryElementsByIds(['event'])[0];
	if (frame instanceof HTMLElement && Window.isWindowOpen && !Window.isWindowOpen('event')) {
		return null;
	}
	return getActiveEventItem();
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

const contentTagOf = (value: unknown): string | null => {
	if (value === null || typeof value !== 'object') return null;
	const variable = value as { type?: unknown; key?: unknown };
	if (typeof variable.key !== 'string' || variable.key.length === 0) return null;
	if (variable.type === 'local') return `<local:${variable.key}>`;
	if (variable.type === 'global') return `<global:${variable.key}>`;
	return null;
};

const promptParamsOf = (id: string, params: unknown): unknown => {
	if (id !== 'setText' || params === null || typeof params !== 'object') return params;
	const record = params as Record<string, unknown>;
	if (!Array.isArray(record.properties)) return params;
	return {
		...record,
		properties: (record.properties as Array<Record<string, unknown>>).map((property) => {
			if (!property || property.key !== 'content') return property;
			const tag = contentTagOf(property.value);
			return tag ? { key: property.key, value: tag } : property;
		})
	};
};

export function formatCommandSamples(commands: unknown, limit = 12): string {
	const stripped = stripCommands(commands) as Array<Record<string, unknown>>;
	const list: Array<Record<string, unknown>> = [];
	const walk = (items: Array<Record<string, unknown>>): void => {
		for (const item of items) {
			if (list.length >= limit) return;
			const id =
				typeof item.id === 'string' && item.id.startsWith('!') ? item.id.slice(1) : item.id;
			list.push({
				id,
				params: typeof id === 'string' ? promptParamsOf(id, item.params) : item.params
			});
			if (Array.isArray(item.commands)) {
				walk(item.commands as Array<Record<string, unknown>>);
			}
		}
	};
	walk(stripped);
	return list.length > 0 ? JSON.stringify(list) : '';
}

export function formatProjectCommandSamples(limit = 10): string {
	const getAll = EventEditor.getAllLocalEvents as
		| (() => Record<string, Array<{ commands?: unknown }>>)
		| null;
	if (typeof getAll !== 'function') return '';
	let map: Record<string, Array<{ commands?: unknown }>>;
	try {
		map = getAll.call(EventEditor);
	} catch {
		return '';
	}
	const samples = new Map<string, unknown>();
	let scanned = 0;
	const walk = (commands: unknown): void => {
		if (!Array.isArray(commands) || samples.size >= limit || scanned > 2000) return;
		for (const item of commands as Array<{
			id?: string;
			params?: Record<string, unknown>;
			commands?: unknown;
		}>) {
			scanned += 1;
			const rawId = item?.id;
			const id = typeof rawId === 'string' && rawId.startsWith('!') ? rawId.slice(1) : rawId;
			const params = item?.params;
			if (
				typeof id === 'string' &&
				id.length > 0 &&
				!samples.has(id) &&
				params &&
				Object.keys(params).length > 0
			) {
				const size = JSON.stringify(params).length;
				if (size <= 400) samples.set(id, promptParamsOf(id, params));
			}
			walk(item?.commands);
			if (samples.size >= limit || scanned > 2000) return;
		}
	};
	for (const events of Object.values(map)) {
		for (const event of events) {
			walk(event?.commands);
			if (samples.size >= limit) break;
		}
		if (samples.size >= limit) break;
	}
	if (samples.size === 0) return '';
	return JSON.stringify([...samples.entries()].map(([id, params]) => ({ id, params })));
}

export interface SelectedCommandInfo {
	line: number;
	id: string;
	params: Record<string, unknown>;
}

export function getSelectedCommandInfo(): SelectedCommandInfo | null {
	const list = EventEditor.commandList as unknown as
		| { getSelectedCommand?: () => SelectedCommandInfo | null }
		| null
		| undefined;
	try {
		return list?.getSelectedCommand?.() ?? null;
	} catch {
		return null;
	}
}

export function getActiveTabId(): string {
	const project = getEditorStore().project as { activeTab?: string } | null | undefined;
	return typeof project?.activeTab === 'string' ? project.activeTab : '';
}

export function formatSelectedCommand(): string {
	const selected = getSelectedCommandInfo();
	if (!selected) return '';
	return JSON.stringify({ line: selected.line, id: selected.id, params: selected.params });
}

export function formatEditorState(): string {
	const project = getEditorStore().project as
		| { activeTab?: string; openTabs?: string[] }
		| null
		| undefined;
	const tabId = getActiveTabId();
	const manifest = Data.manifest as
		| { guidMap?: Record<string, { path?: string; name?: string } | undefined> }
		| null
		| undefined;
	const tabEntry = tabId ? manifest?.guidMap?.[tabId] : undefined;
	const item = getActiveEventItem();
	const selected = getSelectedCommandInfo();
	return JSON.stringify(
		{
			project: getProjectName(),
			activeTab: tabId ? (tabEntry?.path ?? tabId) : '',
			openTabs: project?.openTabs?.length ?? 0,
			event: item ? { id: item.id, name: item.name, lines: countVisibleLines() } : null,
			selectedCommand: selected ? { line: selected.line, id: selected.id } : null
		},
		null,
		1
	);
}

export function formatProjectFiles(limit = 160): string {
	const manifest = Data.manifest as
		| { guidMap?: Record<string, { path?: string } | undefined> }
		| null
		| undefined;
	const paths = new Set<string>();
	for (const entry of Object.values(manifest?.guidMap ?? {})) {
		if (typeof entry?.path === 'string' && entry.path.length > 0) paths.add(entry.path);
	}
	const list = [...paths].sort();
	const shown = list.slice(0, limit);
	const lines = [`文件总数：${list.length}`, ...shown];
	if (list.length > shown.length) {
		lines.push(`（仅列出前 ${shown.length} 个；其余文件可用 yami-query 读取）`);
	}
	return lines.join('\n');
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
