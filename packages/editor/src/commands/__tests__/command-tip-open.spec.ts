import { afterEach, describe, expect, it, vi } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { CommandSuggestion } from '@app/commands/command-tip';
import { Window } from '@app/tools/window-object.ts';

describe('CommandSuggestion.open：定位点缺失不得静默不打开', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		Command.target = null as never;
	});

	it('getSelectionPosition 返回 null 时仍然打开 command-widget', () => {
		Window.open = vi.fn();
		const list = document.createElement('div') as unknown as HTMLElement & {
			scrollAndResize: () => void;
			getSelectionPosition: () => null;
			updateCommandNames: () => void;
			update: () => void;
			selectDefaultCommand: () => void;
			resize: () => void;
		};
		list.scrollAndResize = vi.fn();
		list.getSelectionPosition = () => null;
		list.updateCommandNames = vi.fn();
		list.update = vi.fn();
		list.selectDefaultCommand = vi.fn();
		list.resize = vi.fn();
		document.body.appendChild(list);
		Command.target = list as never;

		CommandSuggestion.widget = { style: {} } as never;
		CommandSuggestion.searcher = { input: {} } as never;
		CommandSuggestion.list = list as never;

		expect(() => CommandSuggestion.open!()).not.toThrow();
		expect(Window.open).toHaveBeenCalledWith('command-widget');
	});

	it('windowClose 通过句柄的 element 隐藏列表（handle 没有 classList）', () => {
		const element = document.createElement('div');
		element.className = 'tree-list';
		document.body.appendChild(element);
		const list = {
			element,
			syncRenderRows: vi.fn()
		};
		CommandSuggestion.list = list as never;
		CommandSuggestion.searcher = { input: {} } as never;

		expect(() => CommandSuggestion.windowClose!({} as never)).not.toThrow();
		expect(element.classList.contains('hidden')).toBe(true);
	});
});
