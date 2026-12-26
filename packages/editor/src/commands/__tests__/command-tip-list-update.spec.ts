import { afterEach, describe, expect, it, vi } from 'vitest';

// `listUpdate` 的行数来自列表宿主；这里固定成非零，才能验证「行数够但会话未激活」的分支。
vi.mock('@open-yami/ui-kit', async (importOriginal) => ({
	...(await importOriginal<typeof import('@open-yami/ui-kit')>()),
	treeRowCount: () => 5
}));

import { CommandSuggestion } from '@app/commands/command-tip';
import { Command } from '@app/commands/command-object.ts';
import { Window } from '@app/tools/window-object.ts';

describe('CommandSuggestion.listUpdate：只在建议会话内显示', () => {
	afterEach(() => {
		CommandSuggestion.active = false;
		document.body.innerHTML = '';
	});

	it('会话未激活时（初始化加载 commands.json 触发 update）保持隐藏', () => {
		CommandSuggestion.active = false;
		const list = document.createElement('div');
		document.body.appendChild(list);
		Command.target = list as never;
		CommandSuggestion.widget = { x: 10, y: 10, style: {} } as never;
		CommandSuggestion.list = list as never;

		CommandSuggestion.listUpdate!.call(list as never, new Event('update'));

		expect(list.classList.contains('hidden')).toBe(true);
	});

	it('open 会激活会话，windowClose 复位', () => {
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
		CommandSuggestion.widget = { style: {}, x: 0, y: 0, contains: () => false } as never;
		CommandSuggestion.searcher = {
			input: document.createElement('input'),
			contains: () => false
		} as never;
		CommandSuggestion.list = list as never;

		CommandSuggestion.open!();
		expect(CommandSuggestion.active).toBe(true);

		CommandSuggestion.windowClose!(new Event('close'));
		expect(CommandSuggestion.active).toBe(false);
	});
});
