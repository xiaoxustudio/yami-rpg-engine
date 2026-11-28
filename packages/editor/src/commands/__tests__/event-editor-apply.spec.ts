import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor';
import '@app/commands/event-editor-events.ts';

/**
 * 事件编辑器「确定」时的落盘：
 *
 * local 事件原来只在**没有 callback** 时才写回 `item.event.commands`，
 * 而有 callback 的路径（从 UI/场景的事件列表点进来）只调 callback，
 * 于是「改完命令 → 确定 → 再打开」看不到修改。这里钉住两条路径都必须写回。
 */
describe('EventEditor.apply：local 事件必须把命令写回 event', () => {
	afterEach(() => {
		EventEditor.data = null;
		vi.restoreAllMocks();
	});

	const makeItem = (callback: (() => void) | null) => {
		const event = { type: 'autorun', enabled: true, commands: [] as unknown[] };
		const item = {
			class: 'local',
			changed: true,
			inserting: false,
			callback,
			event,
			commands: [{ id: 1 }]
		};
		return { event, item };
	};

	it('有 callback 时也写回（callback 只负责通知列表页）', () => {
		const saved = { type: 'autorun', commands: [{ id: 1 }] };
		EventEditor.save = vi.fn(() => saved) as never;
		const callback = vi.fn();
		const { event, item } = makeItem(callback);
		EventEditor.data = [item] as never;

		EventEditor.apply!({} as never);

		expect(callback).toHaveBeenCalledTimes(1);
		expect(event.commands).toBe(saved.commands);
		expect(event.type).toBe('autorun');
		expect(item.changed).toBe(false);
	});

	it('changed=false 但命令已加载（编辑未派发 change）也必须写回', () => {
		const saved = { type: 'autorun', commands: [{ id: 3 }] };
		EventEditor.save = vi.fn(() => saved) as never;
		const { event, item } = makeItem(null);
		item.changed = false;
		EventEditor.data = [item] as never;

		EventEditor.apply!({} as never);

		expect(event.commands).toBe(saved.commands);
	});

	it('没有 callback 的路径同样写回', () => {
		const saved = { type: 'create', commands: [{ id: 2 }] };
		EventEditor.save = vi.fn(() => saved) as never;
		const { event, item } = makeItem(null);
		EventEditor.data = [item] as never;

		EventEditor.apply!({} as never);

		expect(event.commands).toBe(saved.commands);
		expect(event.type).toBe('create');
	});
});
