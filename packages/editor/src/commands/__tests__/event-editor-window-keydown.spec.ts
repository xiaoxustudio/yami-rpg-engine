import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor';
import '@app/commands/event-editor-events.ts';
import { Window } from '@app/tools/window-object.ts';
import { installNumpadDeleteAdapter } from '@app/utils/event-accessors';

const pressDelete = (target: EventTarget = document.body): KeyboardEvent => {
	const event = new KeyboardEvent('keydown', {
		bubbles: true,
		cancelable: true,
		code: 'Delete',
		key: 'Delete'
	});
	target.dispatchEvent(event);
	return event;
};

const topWindowOf = (id: string): void => {
	vi.spyOn(
		Window as unknown as { getTopWindow: () => { id: string } },
		'getTopWindow'
	).mockReturnValue({ id });
};

const bindTopEventWindow = (): void => topWindowOf('event');

describe('EventEditor.windowKeydown：Delete 删除选中指令', () => {
	afterEach(() => {
		window.removeEventListener('keydown', EventEditor.windowKeydown as EventListener);
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	it('事件窗口在最上层、焦点不在输入框时，Delete 交给命令列表', () => {
		bindTopEventWindow();
		const remove = vi.fn();
		EventEditor.commandList = { delete: remove } as never;
		window.addEventListener('keydown', EventEditor.windowKeydown as EventListener);

		const event = pressDelete();

		expect(remove).toHaveBeenCalledOnce();
		expect(event.defaultPrevented).toBe(true);
	});

	it('焦点在输入框里时不动指令（键盘要留给文字编辑）', () => {
		bindTopEventWindow();
		const remove = vi.fn();
		EventEditor.commandList = { delete: remove } as never;
		window.addEventListener('keydown', EventEditor.windowKeydown as EventListener);
		const input = document.createElement('input');
		document.body.appendChild(input);

		pressDelete(input);

		expect(remove).not.toHaveBeenCalled();
	});

	it('顶层窗口不是事件窗口时不动指令（例如指令编辑窗口）', () => {
		topWindowOf('command');
		const remove = vi.fn();
		EventEditor.commandList = { delete: remove } as never;
		window.addEventListener('keydown', EventEditor.windowKeydown as EventListener);

		pressDelete();

		expect(remove).not.toHaveBeenCalled();
	});

	it('命令列表自己已经处理（defaultPrevented）时不重复删除', () => {
		bindTopEventWindow();
		const remove = vi.fn();
		EventEditor.commandList = { delete: remove } as never;
		window.addEventListener('keydown', EventEditor.windowKeydown as EventListener);

		const event = new KeyboardEvent('keydown', {
			bubbles: true,
			cancelable: true,
			code: 'Delete',
			key: 'Delete'
		});
		event.preventDefault();
		document.body.dispatchEvent(event);

		expect(remove).not.toHaveBeenCalled();
	});

	it('小键盘 Delete（NumLock 关闭时 . 的 key 是 Delete）经适配后同样能删', () => {
		bindTopEventWindow();
		const remove = vi.fn();
		EventEditor.commandList = { delete: remove } as never;
		window.addEventListener('keydown', EventEditor.windowKeydown as EventListener);
		const dispose = installNumpadDeleteAdapter();
		try {
			document.body.dispatchEvent(
				new KeyboardEvent('keydown', {
					bubbles: true,
					cancelable: true,
					code: 'NumpadDecimal',
					key: 'Delete'
				})
			);
			expect(remove).toHaveBeenCalledOnce();
		} finally {
			dispose();
		}
	});
});
