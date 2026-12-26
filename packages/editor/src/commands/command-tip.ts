import {
	getListConfig,
	isTreeItemRendered,
	setTreeItemClass,
	treeItemOf,
	treeRowCount,
	treeRowElement,
	treeRowIndexOf
} from '@open-yami/ui-kit';
import { elementDataOf, type TreeListHost } from '@open-yami/ui-kit';
import { textBoxApiOf } from '@app/utils/text-box-api';
import { treeListOf } from '@app/components/tree-list.ts';
import { commandSuggestionNodes } from '@app/composables/suggestion-nodes';
import type { ControlApi } from '@app/composables/control-refs';
import { controlApiOfElement } from '@app/utils/control-instance';
import { Window } from '@app/tools/window-object.ts';
import { getWindowStore } from '@app/stores/window';
import {
	dispatchUpdateEvent,
	getFocus,
	hasClass,
	hide,
	on,
	read,
	setTooltip,
	show
} from '@app/utils/element-utils.ts';
import { Command } from '@app/commands/command-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { getYamiI18n } from '@app/i18n';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { parseLocalTip } from '@app/localize/dom-localizer';
import { compress } from '@app/utils/string';
import { ROW_HEIGHT, TIP_MAX_LINES, TIP_MIN_BELOW_LINES } from '@app/constants/editor.ts';

export interface CommandSuggestionItem {
	value: string;
	name?: string;
	desc?: string;
	unspacedName?: string;
	class: string;
	keywords?: string;
	expanded?: boolean;
	children?: CommandSuggestionItem[] | null;
	element?: HTMLElement & { item: CommandSuggestionItem };
	item?: CommandSuggestionItem;
}

// oxlint-disable-next-line no-explicit-any
type ListMethod = ((...args: any[]) => any) | null;

type CommandSuggestionList = TreeListHost & {
	/** 以下都由 bindListMethods / initialize 补挂，句柄本身没有 */
	searchNodesAlgorithm?(
		data: CommandSuggestionItem[],
		keyword: RegExp,
		list: CommandSuggestionItem[]
	): void;
	updateCommandNames?(): void;
	createCommandTip?(item?: CommandSuggestionItem): void;
	selectDefaultCommand?(): void;
	creators?: ListMethod[];
	initialized?: boolean;
	pressing?: ((event: PointerEvent) => void) | null;
	scrollAndResize?(): void;
	getSelectionPosition?(): { x: number; y: number } | null;
	dispatchUpdateEvent?(): void;
};

interface CommandSuggestionWidget extends HTMLElement {
	enableAmbient: boolean;
	x: number;
	y: number;
}

type CommandSuggestionSearcher = Omit<ControlApi, 'input'> & {
	input: HTMLInputElement & { id: string };
};

interface CommandSuggestionShape {
	widget: CommandSuggestionWidget;
	searcher: CommandSuggestionSearcher;
	list: CommandSuggestionList;
	data: CommandSuggestionItem[] | null;
	/** 首次加载中的 commands.json；落地后 data 才是数组 */
	loading: Promise<CommandSuggestionItem[]> | null;
	initialize: (() => void) | null;
	/** 建议会话是否激活（widget 打开到关闭之间）：列表只在会话内可见 */
	active: boolean;
	open: (() => void) | null;
	select: ((item: CommandSuggestionItem) => void) | null;
	windowLocalize: ((event: Event) => void) | null;
	windowClose: ((event: Event) => void) | null;
	pointerdown: ((event: PointerEvent) => void) | null;
	searcherKeydown: ((event: KeyboardEvent) => void) | null;
	searcherInput: ((event: InputEvent) => void) | null;
	listKeydown: ((this: CommandSuggestionList, event: KeyboardEvent) => void) | null;
	listPointerdown: ((this: CommandSuggestionList, event: PointerEvent) => void) | null;
	listUpdate: ((this: HTMLElement & CommandSuggestionList, event: Event) => void) | null;
	listOpen:
		| ((this: CommandSuggestionList, event: Event & { value: CommandSuggestionItem }) => void)
		| null;
}

export const CommandSuggestion = {
	data: null,
	initialize: null,
	active: false,
	open: null,
	select: null,
	windowLocalize: null,
	windowClose: null,
	pointerdown: null,
	searcherKeydown: null,
	searcherInput: null,
	listKeydown: null,
	listPointerdown: null,
	listUpdate: null,
	listOpen: null
} satisfies Partial<CommandSuggestionShape> as CommandSuggestionShape;

function ensureDomBound() {
	if (CommandSuggestion.widget) return;
	const widget = commandSuggestionNodes
		.pickHandle('widget')
		?.element() as CommandSuggestionWidget | null;
	if (!widget) return;
	CommandSuggestion.widget = widget;
	CommandSuggestion.searcher =
		(commandSuggestionNodes.getTarget('searcher') as CommandSuggestionSearcher | null) ??
		(controlApiOfElement(
			commandSuggestionNodes.pickHandle('searcher')?.element()
		) as CommandSuggestionSearcher | null) ??
		({} as CommandSuggestionSearcher);
	CommandSuggestion.list = treeListOf(
		commandSuggestionNodes.pickHandle('suggestions')?.element()
	) as CommandSuggestionList;
	bindListMethods();
}

function bindListMethods() {
	const list = CommandSuggestion.list!;
	list.searchNodesAlgorithm = function (
		data: CommandSuggestionItem[],
		keyword: RegExp,
		list: CommandSuggestionItem[]
	): void {
		const length = data.length;
		for (let i = 0; i < length; i++) {
			const item = data[i];
			switch (item.class) {
				default: {
					if (
						keyword.test(item.unspacedName ?? '') ||
						keyword.test(item.name ?? '') ||
						keyword.test(item.class) ||
						keyword.test(item.value) ||
						keyword.test(item.keywords ?? '')
					) {
						list.push(item);
					}
					const children = item.children;
					if (children instanceof Array) {
						this.searchNodesAlgorithm!(children, keyword, list);
					}
					continue;
				}
				case 'custom':
					if (
						keyword.test(item.unspacedName ?? '') ||
						keyword.test(item.class) ||
						keyword.test(item.keywords ?? '')
					) {
						list.push(item);
					}
					continue;
			}
		}
	};

	list.updateCommandNames = (function IIFE() {
		const update = (data: CommandSuggestionItem[], get: (key: string) => string): void => {
			const length = data.length;
			for (let i = 0; i < length; i++) {
				const item = data[i];
				const key = item.value;
				const isPluginGroup = key.startsWith('group:');
				const name = isPluginGroup && item.name ? item.name : get(key);
				const desc = isPluginGroup && item.desc ? item.desc : get(key + '.desc');
				item.name = name;
				item.desc = desc;
				item.unspacedName = compress(name);
				const children = item.children;
				if (children instanceof Array && key !== 'custom' && !isPluginGroup) {
					update(children, get);
				}
			}
		};
		return function (this: CommandSuggestionList): void {
			update(this.data as object[] as CommandSuggestionItem[], (key: string) =>
				t('command.' + key)
			);
		};
	})();

	list.createCommandTip = (function IIFE() {
		const separator = /\s*,\s*/;
		return function (item: CommandSuggestionItem): void {
			const element = treeRowElement(item);
			if (element === undefined) return;
			const words = Command.words;
			words.push(item.class);
			if (item.class !== 'custom') {
				words.push(item.value);
			}
			if (item.keywords) {
				for (const keyword of item.keywords.split(separator)) {
					words.push(keyword);
				}
			}
			const tip1 = item.class === 'folder' ? '' : `$${item.name}\n${item.desc ?? ''}\n`;
			const tip2 = `$${t('command.keywords')}\n${words.join(', ')}`;
			setTreeItemClass(item, 'command-suggestion-item', true);
			setTooltip(element, parseLocalTip(tip1 + tip2, ''));
		};
	})();

	list.selectDefaultCommand = function (this: CommandSuggestionList): void {
		const selection = this.read();
		if (selection && selection.class !== 'folder') {
			if (treeRowIndexOf(this, selection) !== -1) {
				this.scrollToSelection('middle');
			}
		}
	};
}

CommandSuggestion.initialize = function (): void {
	ensureDomBound();
	if (!this.widget) return;
	this.widget.enableAmbient = false;

	textBoxApiOf(this.searcher)?.addCloseButton();
	const input = this.searcher.input;
	input.id = 'command-searcher-input';

	const { list } = this;
	list.bind(() => this.data);

	// oxlint-disable-next-line unbound-method -- 补挂函数的 this 由树列表在调用时绑定
	getListConfig(list).creators.push(list.createCommandTip! as (item: unknown) => void);

	this.loading = File.get!<CommandSuggestionItem[]>({
		local: 'commands.json',
		type: 'json'
	}).then((data: CommandSuggestionItem[]) => {
		this.data = data;
		list.update();
		return data;
	});

	window.addEventListener('localize', this.windowLocalize!);
	on(this.widget, 'close', this.windowClose!);
	on(this.searcher, 'keydown', this.searcherKeydown!);
	on(this.searcher, 'input', this.searcherInput!);
	on(this.searcher, 'compositionend', this.searcherInput!);
	on(list, 'keydown', this.listKeydown!);
	on(list, 'pointerdown', this.listPointerdown!);
	on(list, 'update', this.listUpdate!);
	on(list, 'open', this.listOpen!);
};

CommandSuggestion.open = function (): void {
	this.active = true;
	const list = Command.target as CommandSuggestionList;
	list.scrollAndResize!();
	const point = list.getSelectionPosition!();
	const rect = (Command.target as HTMLElement).getBoundingClientRect?.();
	const x = (point?.x ?? rect?.x ?? 0) - 5;
	const y = point?.y ?? rect?.y ?? 0;
	Window.open!('command-widget');
	const { widget, list: suggestionList, searcher } = this;
	widget.x = x;
	widget.y = y;
	widget.style.left = `${x}px`;
	widget.style.top = `${y}px`;
	if (!elementDataOf<{ initialized?: boolean }>(suggestionList).initialized) {
		elementDataOf<{ initialized?: boolean }>(suggestionList).initialized = true;
		suggestionList.updateCommandNames!();
		suggestionList.update();
		suggestionList.selectDefaultCommand!();
	} else {
		dispatchUpdateEvent(suggestionList.element);
		suggestionList.resize();
	}
	getFocus(searcher);
	window.addEventListener('pointerdown', this.pointerdown!, { capture: true });
};

CommandSuggestion.select = function (item: CommandSuggestionItem): void {
	Window.close!('command-widget');
	Command.open!(item.value);
};

CommandSuggestion.windowLocalize = function (_event: Event): void {
	const { list } = CommandSuggestion;
	if (elementDataOf<{ initialized?: boolean }>(list).initialized) {
		elementDataOf<{ initialized?: boolean }>(list).initialized = false;
		list.syncRenderRows();
	}
};

CommandSuggestion.windowClose = function (_event: Event): void {
	CommandSuggestion.active = false;
	textBoxApiOf(CommandSuggestion.searcher)?.deleteInputContent?.();
	hide(CommandSuggestion.list.element);
	window.removeEventListener('pointerdown', CommandSuggestion.pointerdown!, {
		capture: true
	});
};

CommandSuggestion.pointerdown = function (event: PointerEvent): void {
	const { widget, list } = CommandSuggestion;
	if (!widget.contains(event.target as Node) && !list.contains(event.target as Node)) {
		event.preventDefault();
		Window.close!('command-widget');
	}
};

CommandSuggestion.searcherKeydown = function (event: KeyboardEvent): void {
	switch (event.code) {
		case 'ArrowUp':
		case 'ArrowDown':
			event.preventDefault();
			CommandSuggestion.list.selectRelative(event.code.slice(5).toLowerCase());
			break;
		case 'PageUp':
			CommandSuggestion.list.pageUp(true);
			break;
		case 'PageDown':
			CommandSuggestion.list.pageDown(true);
			break;
		case 'Enter':
		case 'NumpadEnter': {
			const item = read(CommandSuggestion.list);
			if (item && !hasClass(CommandSuggestion.list, 'hidden')) {
				event.stopPropagation();
				CommandSuggestion.list.open(item);
			}
			break;
		}
	}
};

CommandSuggestion.searcherInput = function (event: InputEvent): void {
	if (event.inputType !== 'insertCompositionText') {
		const text = compress(read(this));
		CommandSuggestion.list.searchNodes(text);
		CommandSuggestion.list.selectDefaultCommand!();
	}
};

CommandSuggestion.listKeydown = function (event: KeyboardEvent): void {
	switch (event.code) {
		case 'Tab':
			event.preventDefault();
			CommandSuggestion.searcher.input!.focus();
			break;
		case 'Home':
			event.preventDefault();
			this.scrollToHome();
			break;
		case 'End':
			event.preventDefault();
			this.scrollToEnd();
			break;
		case 'PageUp':
			event.preventDefault();
			this.pageUp(true);
			break;
		case 'PageDown':
			event.preventDefault();
			this.pageDown(true);
			break;
	}
};

CommandSuggestion.listPointerdown = function (event: PointerEvent): void {
	const item = treeItemOf<CommandSuggestionItem>(event.target);
	if (item === undefined || item.class === 'folder') return;
	const element = treeRowElement(item);
	if (element === undefined) return;
	const pointerup = (event: PointerEvent) => {
		if (this.pressing === pointerup) {
			this.pressing = null;
			if (element.contains(event.target as Node)) {
				CommandSuggestion.select!(item);
			}
		}
	};
	this.pressing = pointerup;
	window.addEventListener('pointerup', pointerup, { once: true });
};

CommandSuggestion.listUpdate = function (_event: Event): void {
	const { x, y } = CommandSuggestion.widget;
	const space = window.innerHeight - y - ROW_HEIGHT;
	const below = space >= TIP_MIN_BELOW_LINES * ROW_HEIGHT;
	const capacity = below ? Math.floor(space / ROW_HEIGHT) : Math.floor(y / ROW_HEIGHT);
	const lines = Math.min(treeRowCount(this), capacity, TIP_MAX_LINES);
	const top = below ? y + ROW_HEIGHT : y - lines * ROW_HEIGHT;
	// 建议列表只在建议会话内可见。初始化时 commands.json 的加载会触发一次 `update`；
	// 只按行数判断就会把列表 show 在默认坐标上（首次进入项目即出现）。
	if (lines !== 0 && CommandSuggestion.active) {
		this.style.left = `${x}px`;
		this.style.top = `${top}px`;
		this.style.height = `${lines * ROW_HEIGHT}px`;
		this.style.zIndex = (getWindowStore().stack.length + 1).toString();
		show(this);
	} else {
		hide(this);
	}
};

CommandSuggestion.listOpen = function (event: Event & { value: CommandSuggestionItem }): void {
	const item = event.value;
	if (item.class !== 'folder' && isTreeItemRendered(item)) {
		CommandSuggestion.select!(item);
	}
};
