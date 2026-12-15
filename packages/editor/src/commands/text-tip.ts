import {
	isTreeItemRendered,
	setTreeItemClass,
	treeItemOf,
	treeRowCount,
	treeRowElement,
	treeRowIndexOf,
	treeRowItemAt
} from '@yami/ui-kit';
import { elementDataOf, type TreeListHost } from '@yami/ui-kit';
import { createTreeList, treeListOf } from '@app/components/tree-list.ts';
import { textSuggestionNodes } from '@app/composables/suggestion-nodes';
import { getWindowStore } from '@app/stores/window';
import { elementOf, hasClass, hide, on, rect, show } from '@app/utils/element-utils';
import { controlApiOfElement } from '@app/utils/control-instance';
import { Fragment, h, render, type VNode } from 'vue';
import { ROW_HEIGHT, TIP_MAX_LINES, TIP_MIN_BELOW_LINES } from '@app/constants/editor.ts';

interface TextSuggestionItem {
	name: string;
	icon?: string;
	class?: string;
	comment?: string;
	refCount?: number;
	element?: HTMLElement & { item: TextSuggestionItem };
}

// oxlint-disable-next-line no-explicit-any
type ListMethod = ((...args: any[]) => any) | null;

type TextSuggestionList = Omit<
	TreeListHost,
	'read' | 'select' | 'open' | 'bind' | 'updateNodeElement'
> & {
	selectDefaultCommand?: ListMethod;
	updateNodeElement?: ListMethod;
	pressing?: ((event: PointerEvent) => void) | null;
	/** 空列表占位时也必须是句柄：`createTreeList()` 不挂到 DOM，方法照样能用 */
	bind(getter: () => TextSuggestionItem[] | null): void;
	read(): TextSuggestionItem | null;
	select(item: TextSuggestionItem): void;
	open(item: TextSuggestionItem): void;
};

export interface TextSuggestionTarget {
	generator?: () => TextSuggestionItem[];
	input?: { select(): void };
	insert?(name: string): void;
	rect?(): { left: number; top: number; bottom: number; width: number };
	read?(): string;
	contains(node: Node | null): boolean;
	addEventListener(
		type: string,
		listener: (event: Event) => void,
		options?: Record<string, unknown>
	): void;
	removeEventListener(
		type: string,
		listener: (event: Event) => void,
		options?: Record<string, unknown>
	): void;
}

type TextBoxMethod = ((this: TextSuggestionTarget, event: Event) => void) | null;

interface TextSuggestionShape {
	list: TextSuggestionList;
	inserting: boolean;
	target: TextSuggestionTarget | null;
	data: TextSuggestionItem[] | null;
	initialize: (() => void) | null;
	listen: ((textBox: unknown, generator: () => TextSuggestionItem[]) => void) | null;
	open: ((target: TextSuggestionTarget) => void) | null;
	close: (() => void) | null;
	select: ((item: TextSuggestionItem) => void) | null;
	createData: (() => void) | null;
	textBoxFocus: TextBoxMethod;
	textBoxBlur: TextBoxMethod;
	textBoxKeydown: TextBoxMethod;
	textBoxInput: TextBoxMethod;
	listPointerdown: ((this: TextSuggestionList, event: Event) => void) | null;
	listUpdate: ((this: TextSuggestionList, event: Event) => void) | null;
	listOpen:
		| ((this: TextSuggestionList, event: Event & { value: TextSuggestionItem }) => void)
		| null;
}

function createEmptyList(): TextSuggestionList {
	return createTreeList();
}

export const TextSuggestion: TextSuggestionShape = {
	list:
		(textSuggestionNodes
			.pickHandle('suggestions')
			?.element() as unknown as TextSuggestionList) ?? createEmptyList(),
	inserting: false,
	target: null,
	data: null,
	initialize: null,
	listen: null,
	open: null,
	close: null,
	select: null,
	createData: null,
	textBoxFocus: null,
	textBoxBlur: null,
	textBoxKeydown: null,
	textBoxInput: null,
	listPointerdown: null,
	listUpdate: null,
	listOpen: null
};

TextSuggestion.list.updateNodeElement = null;
TextSuggestion.list.selectDefaultCommand = null;

TextSuggestion.initialize = function (this: TextSuggestionShape): void {
	const element = treeListOf(
		textSuggestionNodes.pickHandle('suggestions')?.element()
	) as TextSuggestionList | null;
	if (element && element !== this.list) {
		element.updateNodeElement = this.list.updateNodeElement;
		element.selectDefaultCommand = this.list.selectDefaultCommand;
		this.list = element;
	}
	const { list } = this;
	list.bind(() => this.data);

	on(list, 'pointerdown', this.listPointerdown!);
	on(list, 'update', this.listUpdate!);
	on(list, 'open', this.listOpen!);
};

const suggestionTargetOf = (target: unknown): TextSuggestionTarget | null => {
	if (target == null) return null;
	const element = target instanceof HTMLElement ? target : elementOf(target);
	if (!element) return null;
	const api = target instanceof HTMLElement ? controlApiOfElement(target) : target;
	if (!api) return target as TextSuggestionTarget;
	return new Proxy(element, {
		get(el, prop) {
			const own = Reflect.get(el, prop, el);
			if (own !== undefined) return typeof own === 'function' ? own.bind(el) : own;
			const member = (api as Record<string, unknown>)[prop as string];
			return typeof member === 'function' ? member.bind(api) : member;
		},
		set(el, prop, value) {
			return Reflect.set(el, prop, value, el);
		}
	}) as unknown as TextSuggestionTarget;
};

TextSuggestion.listen = function (
	this: TextSuggestionShape,
	textBox: unknown,
	generator: () => TextSuggestionItem[]
): void {
	const target = suggestionTargetOf(textBox);
	if (!target) return;
	target.generator = generator;
	const listen = (type: string, handler: TextBoxMethod): void => {
		if (!handler) return;
		target.addEventListener(type, (event) => handler.call(target, event));
	};
	listen('focus', this.textBoxFocus);
	listen('blur', this.textBoxBlur);
	listen('keydown', this.textBoxKeydown);
	listen('input', this.textBoxInput);
	listen('compositionend', this.textBoxInput);
};

TextSuggestion.open = function (this: TextSuggestionShape, target: TextSuggestionTarget): void {
	if (this.target !== target) {
		this.target = target;
		this.createData!();
		this.list.update();
		this.list.selectDefaultCommand!();
	}
};

TextSuggestion.close = function (this: TextSuggestionShape): void {
	this.target = null;
	this.data = null;
	this.list.clear();
	hide(this.list.element);
};

TextSuggestion.select = function (this: TextSuggestionShape, item: TextSuggestionItem): void {
	this.inserting = true;
	let target: TextSuggestionTarget | { input: { select(): void }; insert(name: string): void } =
		this.target!;
	const strBox = elementDataOf<{ strBox?: TextSuggestionTarget }>(target).strBox;
	if (strBox) {
		target = strBox;
	}
	target.input!.select();
	target?.insert?.(item.name);
	this.inserting = false;
	this.close!();
};

TextSuggestion.createData = function (this: TextSuggestionShape): void {
	if (!this.data) {
		this.data = this.target!.generator?.() ?? null;
	}
};

TextSuggestion.textBoxFocus = function (this: TextSuggestionTarget, _event: Event): void {
	const text = this.read?.().trim() ?? '';
	TextSuggestion.open!(this);
	TextSuggestion.list.searchNodes(text);
	TextSuggestion.list.selectDefaultCommand!();
};

TextSuggestion.textBoxBlur = function (this: TextSuggestionTarget, _event: Event): void {
	TextSuggestion.close!();
};

TextSuggestion.textBoxKeydown = function (this: TextSuggestionTarget, event: KeyboardEvent): void {
	if (!hasClass(TextSuggestion.list.element, 'hidden')) {
		switch (event.code) {
			case 'ArrowUp':
			case 'ArrowDown':
				event.preventDefault();
				TextSuggestion.list.selectRelative(event.code.slice(5).toLowerCase());
				break;
			case 'PageUp':
				TextSuggestion.list.pageUp(true);
				break;
			case 'PageDown':
				TextSuggestion.list.pageDown(true);
				break;
			case 'Enter':
			case 'NumpadEnter': {
				const item = TextSuggestion.list.read();
				if (item) {
					event.stopPropagation();
					TextSuggestion.list.open(item);
				}
				break;
			}
			case 'Escape':
				event.stopPropagation();
				TextSuggestion.close!();
				break;
		}
	}
} as TextBoxMethod;

TextSuggestion.textBoxInput = function (this: TextSuggestionTarget, event: InputEvent): void {
	if (
		this.contains(document.activeElement as Node | null) &&
		TextSuggestion.inserting === false &&
		event.inputType !== 'insertCompositionText'
	) {
		const text = this.read?.().trim() ?? '';
		TextSuggestion.open!(this);
		TextSuggestion.list.searchNodes(text);
		TextSuggestion.list.selectDefaultCommand!();
	}
} as TextBoxMethod;

TextSuggestion.listPointerdown = function (this: TextSuggestionList, event: Event): void {
	const item = treeItemOf<TextSuggestionItem>(event.target);
	if (item === undefined) return;
	const element = treeRowElement(item);
	if (element === undefined) return;
	event.preventDefault();
	const pressing = this.pressing;
	const pointerup = (event: PointerEvent): void => {
		if (pressing === pointerup) {
			this.pressing = null;
			if (element.contains(event.target as Node)) {
				TextSuggestion.select!(item);
			}
		}
	};
	this.pressing = pointerup;
	window.addEventListener('pointerup', pointerup, { once: true });
};

TextSuggestion.listUpdate = function (this: TextSuggestionList, _event: Event): void {
	const r = rect(TextSuggestion.target!);
	const rl = r.left;
	const rt = r.top;
	const rb = r.bottom;
	const rw = r.width;
	const space = window.innerHeight - rb;
	const below = space >= TIP_MIN_BELOW_LINES * ROW_HEIGHT;
	const capacity = below ? Math.floor(space / ROW_HEIGHT) : Math.floor(rt / ROW_HEIGHT);
	const lines = Math.min(treeRowCount(this), capacity, TIP_MAX_LINES);
	const top = below ? rb : rt - lines * ROW_HEIGHT;
	if (
		lines !== 0 &&
		!(
			lines === 1 &&
			treeRowItemAt<TextSuggestionItem>(this, 0)?.name === TextSuggestion.target!.read?.()
		)
	) {
		this.element.style.left = `${rl}px`;
		this.element.style.top = `${top}px`;
		this.element.style.width = `calc(${rw}px - var(--2dpx))`;
		this.element.style.height = `${lines * ROW_HEIGHT}px`;
		this.element.style.zIndex = (getWindowStore().stack.length + 1).toString();
		show(this.element);
	} else {
		hide(this.element);
	}
};

TextSuggestion.listOpen = function (
	this: TextSuggestionList,
	event: Event & { value: TextSuggestionItem }
): void {
	const item = event.value;
	if (isTreeItemRendered(item)) {
		TextSuggestion.select!(item);
	}
};

TextSuggestion.list.updateNodeElement = function (
	this: TextSuggestionList,
	element: HTMLElement
): void {
	if (elementDataOf<{ initialized?: boolean }>(element).initialized) return;
	const item = treeItemOf<TextSuggestionItem>(element);
	if (item === undefined) return;
	elementDataOf<{ initialized?: boolean }>(element).initialized = true;
	const nodes: VNode[] = [];
	const classList = ['text-suggestion-content', 'text'];
	if (item.class) classList.push(item.class);
	nodes.push(h('div', { class: classList }, item.name));
	if (item.refCount) {
		nodes.push(h('div', { class: 'text-suggestion-ref-count text' }, String(item.refCount)));
	}
	if (item.comment) {
		nodes.push(h('div', { class: 'text-suggestion-comment text' }, item.comment));
	}
	render(h(Fragment, nodes), element);
	setTreeItemClass(item, 'text-suggestion-item', true);
};

TextSuggestion.list.selectDefaultCommand = function (this: TextSuggestionList): void {
	const selection = this.read();
	const count = treeRowCount(this);
	if (selection && treeRowIndexOf(this, selection) !== -1) {
		this.scrollToSelection('middle');
		return;
	}
	if (count !== 0) {
		const first = treeRowItemAt<TextSuggestionItem>(this, 0);
		if (first !== undefined) {
			this.select(first);
			this.scrollToSelection('middle');
		}
	}
};
