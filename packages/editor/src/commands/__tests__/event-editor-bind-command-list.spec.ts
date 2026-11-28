import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor';
import '@app/commands/event-editor-initialize.ts';
import { eventEditorNodes } from '@app/composables/editor-window-nodes';

/**
 * 命令列表监听必须**可重试且幂等**：事件窗口懒挂载，initialize 可能早于 CommandList 建出。
 * 早绑丢失会让 `item.changed` 永远为 false —— 点确定等于没保存（真机复现过）。
 */
describe('EventEditor.bindCommandList', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('补绑后 change 会到达 handler，且重复调用不会重复绑定', () => {
		const el = document.createElement('div');
		el.id = 'event-commands';
		document.body.appendChild(el);
		eventEditorNodes.set('commands', el);

		const change = vi.fn();
		EventEditor.commandListChange = change as never;
		EventEditor.commandListUpdate = vi.fn() as never;
		EventEditor.commandListScroll = vi.fn() as never;

		EventEditor.bindCommandList!();
		EventEditor.bindCommandList!();

		el.dispatchEvent(new Event('change'));
		expect(change).toHaveBeenCalledTimes(1);
		expect(EventEditor.commandList).toBe(el);
	});
});
