import { afterEach, describe, expect, it } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import {
	buildScriptSnapshot,
	countVisibleLines,
	formatScript,
	getActiveEventItem
} from '@app/services/ai/context.ts';

const originalList = EventEditor.list;
const originalCommandList = EventEditor.commandList;

const makeItem = (overrides: Partial<EventListItem> = {}): EventListItem =>
	({
		id: 'event-1',
		name: '标题画面',
		filter: 'local',
		type: 'mouseClick',
		event: { type: 'mouseClick', enabled: true, commands: [] },
		commands: [
			{ id: 'callEvent', params: { type: 'global', eventId: 'g1' } },
			{ id: 'showText', params: { text: 'hi' } }
		],
		changed: false,
		...overrides
	}) as unknown as EventListItem;

const mount = (
	item: EventListItem | null,
	rows: Array<{ index: number; text: string; indent: number; folded: boolean }>
): void => {
	EventEditor.list = (item ? { read: () => item } : null) as never;
	EventEditor.commandList = { readRows: () => rows } as never;
};

afterEach(() => {
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
});

describe('buildScriptSnapshot', () => {
	it('把可见行映射为 1 起始的行号', () => {
		mount(makeItem(), [
			{ index: 0, text: '调用: @5 新的游戏', indent: 0, folded: false },
			{ index: 1, text: '', indent: 0, folded: false }
		]);
		const snapshot = buildScriptSnapshot(getActiveEventItem()!);
		expect(snapshot.lines.map((line) => line.line)).toEqual([1, 2]);
		expect(snapshot.lineCount).toBe(2);
		expect(snapshot.lines[0].text).toContain('新的游戏');
		expect(snapshot.truncated).toBe(false);
	});

	it('名字去掉脏标记，rev 随指令变化', () => {
		mount(makeItem({ name: '标题画面*' }), []);
		const first = buildScriptSnapshot(getActiveEventItem()!);
		expect(first.name).toBe('标题画面');
		mount(
			makeItem({
				commands: [{ id: 'showText', params: { type: 'none', text: 'changed' } }] as never
			}),
			[]
		);
		const second = buildScriptSnapshot(getActiveEventItem()!);
		expect(second.rev).not.toBe(first.rev);
	});

	it('超过 400 行时截断并标记', () => {
		const rows = Array.from({ length: 401 }, (_, index) => ({
			index,
			text: `row-${index}`,
			indent: 0,
			folded: false
		}));
		mount(makeItem(), rows);
		const snapshot = buildScriptSnapshot(getActiveEventItem()!);
		expect(snapshot.lineCount).toBe(401);
		expect(snapshot.lines).toHaveLength(400);
		expect(snapshot.truncated).toBe(true);
	});

	it('formatScript 带行号与折叠标记', () => {
		mount(makeItem(), [
			{ index: 0, text: '调用: @5 新的游戏', indent: 0, folded: false },
			{ index: 1, text: '条件', indent: 1, folded: true }
		]);
		const text = formatScript(buildScriptSnapshot(getActiveEventItem()!));
		expect(text).toContain('1\t调用: @5 新的游戏');
		expect(text).toContain('折叠块');
	});
});

describe('active event accessors', () => {
	it('没有打开的事件时返回 null 与 0 行', () => {
		mount(null, []);
		expect(getActiveEventItem()).toBeNull();
		expect(countVisibleLines()).toBe(0);
	});

	it('命令列表缺失时不抛错', () => {
		EventEditor.list = { read: () => makeItem() } as never;
		EventEditor.commandList = null as never;
		expect(countVisibleLines()).toBe(0);
		expect(buildScriptSnapshot(getActiveEventItem()!).lines).toEqual([]);
	});
});
