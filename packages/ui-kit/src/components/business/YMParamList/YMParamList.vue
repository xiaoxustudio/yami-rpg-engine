<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { getListConfig } from '../../../utils/list-config';
import {
	attachDoubleclick,
	clamp,
	cmdOrCtrlKey,
	css,
	dispatchChangeEvent,
	hasClass,
	isInContent,
	macRedoKey,
	read as readElement,
	getRelativeCoords,
	relate
} from '../../../utils/dom';
import { ParamListHistory } from './param-history';
import { createParamListCore, type ParamDataItem } from './param-list-core';
import { attachScrollListener, type ScrollListenerApi } from './scroll-listener';
import { useEventListener } from '../../../composables/useEventListener';

const core = createParamListCore();

interface ClipboardAdapter {
	write(type: string, data: unknown): void;
	read(type: string): unknown[] | null;
	has(type: string): boolean;
}

interface MenuOptions {
	x?: number;
	y?: number;
	close?: () => void;
	minWidth?: number;
}

interface MenuItem {
	type?: string;
	label?: string;
	accelerator?: string;
	enabled?: boolean;
	checked?: boolean;
	click?: () => void;
}

interface Props {
	id?: string;
	filter?: string;
	group?: string;
	flexible?: boolean;
	modelValue?: unknown;
	historyFactory?: (list: ParamListElement) => ParamHistory;
	menuPopup?: (options: MenuOptions, items: MenuItem[]) => void;
	localize?: (key: string) => string;
	clipboard?: ClipboardAdapter | null;
	ctrl?: (keyName: string) => string;
}

type ParamParseItem = { content?: string; class?: string };
type ParamParseSegment = string | HTMLElement | ParamParseItem;

type ParamParseResult = ParamParseSegment | [ParamParseSegment, ParamParseSegment];

interface ParamHistory {
	reset(): void;
	save(data?: unknown): void;
	restore(operation: 'undo' | 'redo'): void;
	canUndo(): boolean;
	canRedo(): boolean;
}

interface ParamObject {
	initialize(list: ParamListElement): void;
	parse(item: unknown, data: unknown[], index: number): ParamParseResult;
	type?: string;
	history?: ParamHistory;
	update?(list: ParamListElement): void;
	target?: ParamListElement;
	open(data?: unknown): void;
	save(): unknown;
	onPaste?(list: ParamListElement, items: unknown[]): void;
}

type ParamItemElement = HTMLElement & {
	dataValue?: number;
	dataItem?: unknown;
	versionId?: number;
};

interface ParamElements extends Array<ParamItemElement> {
	versionId: number;
	count: number;
	start: number;
	end: number;
	head: HTMLElement | null;
	foot: HTMLElement | null;
}

interface ParamSelections extends Array<ParamItemElement | undefined> {
	count: number;
}

type ParamListElement = HTMLElement & {
	flexible: boolean;
	height?: number;
	_paddingTop?: number;
	padded?: boolean;
	object: ParamObject | null;
	type: string | null;
	history: ParamHistory | null;
	data: (ParamDataItem | null)[] | null;
	autoSwitch?: boolean;
	elements: ParamElements;
	selections: ParamSelections;
	start: number | null;
	end: number | null;
	origin: number | null;
	active: number | null;
	inserting: boolean;
	focusing: boolean;
	dragging: DragEventState | null;
	togglable: boolean;
	scrollListener: ScrollListenerApi;
	innerHeight: number;
	paddingTop: number;
	bind(object: ParamObject): HTMLElement;
	read(): (ParamDataItem | null)[] | null;
	write(data: (ParamDataItem | null)[]): void;
	update(): void;
	resize(): void;
	updateFlexibleHeight(): void;
	updateHeadAndFoot(): void;
	updateOnResize(element?: ParamItemElement): void;
	select(start: number, end?: number): void;
	selectMultiple(active: number): void;
	selectAll(): void;
	unselect(): void;
	reselect(): void;
	selectUp(): void;
	selectDown(): void;
	selectMultipleUp(): void;
	selectMultipleDown(): void;
	scrollToSelection(): void;
	insert(): void;
	edit(): void;
	toggle(): void;
	enableItems(items: ParamDataItem[]): void;
	disableItems(items: ParamDataItem[]): void;
	copy(): void;
	paste(): void;
	delete(): void;
	undo(): void;
	redo(): void;
	save(): void;
	clearElements(start: number): void;
	clear(): HTMLElement;
	listFocus(event: Event): void;
	listBlur(event: Event): void;
	keydown(event: KeyboardEvent): void;
	pointerdown(event: PointerEvent): void;
	pointerup(event: PointerEvent): void;
	doubleclick(event: Event): void;
	windowPointerup(event: PointerEvent): void;
	windowPointermove(event: PointerEvent): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
};

type DragEventState = PointerEvent & {
	mode?: string;
	itemIndex?: number;
	itemHeight?: number;
	latest?: PointerEvent;
};

const props = withDefaults(defineProps<Props>(), {
	flexible: false,
	clipboard: null
});

const emit = defineEmits<{
	change: [value: unknown];
	'update:modelValue': [value: unknown];
}>();

const root = ref<HTMLElement | null>(null);

let el: ParamListElement | null = null;

/** 列表能力对象：宿主元素只做 DOM，方法与状态都挂在这里。 */
const api = {} as ParamListElement;

const dragActive = ref(false);

interface ParamRowSegment {
	content: string;
	class?: string;
	element?: HTMLElement;
}

interface ParamRow {
	key: number;
	index: number;
	kind: 'single' | 'pair';
	text?: string;
	first?: ParamRowSegment;
	second?: ParamRowSegment;
	classes: string[];
	item: ParamDataItem | null;
	element?: HTMLElement;
}

const rows = shallowRef<ParamRow[]>([]);
const range = ref({ start: 0, end: 0 });
const headFoot = ref({ marginTop: 0, marginBottom: 0 });
const viewVersion = ref(0);
let rowKeySeq = 0;

const bump = (): void => {
	viewVersion.value++;
};

const state = {
	object: null,
	type: null as string | null,
	data: null as (ParamDataItem | null)[] | null,
	elements: Object.assign([], {
		versionId: 0,
		count: 0,
		start: -1,
		end: -1,
		head: null,
		foot: null
	}),
	selections: Object.assign([], { count: 0 }),
	start: null as number | null,
	end: null as number | null,
	origin: null as unknown,
	active: null as number | null,
	flexible: false,
	inserting: false,
	focusing: false,
	dragging: null as unknown,
	history: null as unknown
};

const exposedStateFields = [
	'object',
	'type',
	'data',
	'elements',
	'selections',
	'start',
	'end',
	'origin',
	'active',
	'flexible',
	'inserting',
	'focusing',
	'dragging',
	'history'
] as const;

const attachStateAccessors = (self: ParamListElement): void => {
	for (const key of exposedStateFields) {
		Object.defineProperty(self, key, {
			configurable: true,
			get: () => state[key],
			set: (value: unknown) => {
				state[key] = value as never;
			}
		});
	}
};

const createHistory = (list: ParamListElement): ParamHistory =>
	props.historyFactory ? props.historyFactory(list) : new ParamListHistory(list);

const getMenuPopup = (): ((options: MenuOptions, items: MenuItem[]) => void) | null =>
	props.menuPopup ?? null;

const getLocalize = (): ((key: string) => string) | null => props.localize ?? null;

const getClipboard = (): ClipboardAdapter | null => props.clipboard;

const getCtrl = (keyName: string): string => (props.ctrl ? props.ctrl(keyName) : 'Ctrl+' + keyName);

const getInnerHeight = (): number => {
	const self = api;
	if (self.flexible) {
		return self.height!;
	}
	let padding = self._paddingTop;
	if (padding === undefined) {
		const style = css(el!);
		const pt = parseInt(style.paddingTop);
		const pb = parseInt(style.paddingBottom);
		padding = self._paddingTop = pt + pb;
	}
	const outerHeight = el!.clientHeight;
	const innerHeight = outerHeight - padding;
	return Math.max(innerHeight, 0);
};

const getPaddingTop = (): number => {
	const self = api;
	let pt = self._paddingTop;
	if (pt === undefined) {
		pt = self._paddingTop = parseInt(css(el!).paddingTop);
	}
	return pt;
};

const bind = (object: ParamObject): HTMLElement => {
	const self = api;
	object.initialize(self);
	object.initialize = () => {};
	self.object = object;
	self.type = `yami.${object.type ?? el!.id}`;
	self.history = object.history ?? createHistory(self);
	return self;
};

const read = (): (ParamDataItem | null)[] | null => api.data;

const write = (data: (ParamDataItem | null)[]): void => {
	const self = api;
	if (self.flexible) {
		self.autoSwitch = true;
	}
	self.data = data;
	update();
	self.history!.reset();
};

const toSegment = (value: unknown): ParamRowSegment => {
	if (typeof value === 'string') return { content: value };
	if (value instanceof HTMLElement) return { content: value.textContent ?? '', element: value };
	const item = value as { content?: unknown; class?: string } | null;
	return {
		content: item?.content == null ? '' : String(item.content),
		class: item?.class
	};
};

const buildRow = (item: ParamDataItem | null, index: number, parsed: unknown): ParamRow => {
	const base = { key: ++rowKeySeq, index, item };
	if (typeof parsed === 'string') {
		return { ...base, kind: 'single', text: parsed, classes: ['one-column'] };
	}
	if (parsed instanceof HTMLElement) {
		return {
			...base,
			kind: 'single',
			text: parsed.textContent ?? '',
			classes: ['one-column']
		};
	}
	if (Array.isArray(parsed)) {
		const [first, second] = parsed as [unknown, unknown];
		return {
			...base,
			kind: 'pair',
			first: toSegment(first),
			second: toSegment(second),
			classes: []
		};
	}
	const result = parsed as { content?: unknown; class?: string } | null;
	const classes = ['one-column'];
	if (result?.class) classes.push(result.class);
	return {
		...base,
		kind: 'single',
		text: result?.content == null ? '' : String(result.content),
		classes
	};
};

const syncElements = (): void => {
	const elements = api.elements;
	const list = rows.value;
	elements.length = 0;
	for (const row of list) elements.push(row as unknown as ParamItemElement);
	elements.count = list.length;
};

const update = (): void => {
	const self = api;
	const { data } = self;
	if (!data) return;
	const object = self.object!;
	const length = data.length;
	const next: ParamRow[] = [];
	for (let i = 0; i < length; i++) {
		const item = data[i];
		next.push(buildRow(item, i, object.parse(item, data, i)));
	}
	next.push({
		key: ++rowKeySeq,
		index: length,
		kind: 'single',
		text: `${length} ${length === 1 ? 'item' : 'items'}`,
		classes: ['weak'],
		item: null
	});
	rows.value = next;
	syncElements();
	const elements = self.elements;
	elements.start = -1;
	elements.end = -1;
	elements.head = null;
	elements.foot = null;
	updateFlexibleHeight();
	object.update?.(self);
	resize();
	reconcileSelection();
	bump();
};

const resize = (): void => {
	const self = api;
	const host = el;
	if (!host) return;
	const ch = host.clientHeight;
	const count = rows.value.length;
	if (ch === 0) return;
	if (count === 0) {
		range.value = { start: 0, end: 0 };
		updateHeadAndFoot();
		return;
	}
	const nextRange = core.computeVisibleRange(host.scrollTop, ch, count);
	if (range.value.start !== nextRange.start || range.value.end !== nextRange.end) {
		range.value = nextRange;
		const elements = self.elements;
		elements.start = nextRange.start;
		elements.end = nextRange.end;
		elements.versionId++;
	}
	updateHeadAndFoot();
};

const updateFlexibleHeight = (): void => {
	const self = api;
	if (self.flexible) {
		const count = self.elements.count;
		const height = core.computeFlexibleHeight(count);
		if (self.height !== height) {
			self.height = height;
			el!.style.height = `${height}px`;
		}
		if (self.autoSwitch) {
			self.autoSwitch = false;
			const detailBox = el!.parentNode as
				| (HTMLElement & {
						open?: () => void;
						close?: () => void;
				  })
				| null;
			if (detailBox?.open && detailBox?.close) {
				if (count !== 1) {
					detailBox.open();
				} else {
					detailBox.close();
				}
			}
		}
	}
};

const updateHeadAndFoot = (): void => {
	const self = api;
	const count = rows.value.length;
	const { start, end } = range.value;
	if (count === 0 || end <= start) {
		headFoot.value = { marginTop: 0, marginBottom: 0 };
		self.elements.head = null;
		self.elements.foot = null;
		return;
	}
	headFoot.value = core.computeHeadAndFootMargins(
		count,
		start,
		end,
		!!getListConfig(self).padded
	);
	self.elements.head = rows.value[start] as unknown as HTMLElement | null;
	self.elements.foot = rows.value[end - 1] as unknown as HTMLElement | null;
};

const updateOnResize = (_element?: ParamItemElement): void => {};

const select = (start: number, end: number = start): void => {
	const self = api;
	const count = self.elements.count;
	const resolved = core.resolveSelectionRange(start, end, count, (index) => {
		return !!rows.value[index]?.item;
	});

	unselect();

	if (resolved === null) {
		self.start = null;
		self.end = null;
		self.origin = null;
		self.active = null;
		bump();
		return;
	}

	self.start = resolved.start;
	self.end = resolved.end;
	self.origin = resolved.start;
	self.active = resolved.start;

	reselect();
	bump();
};

const selectMultiple = (active: number): void => {
	const self = api;
	const origin = self.origin!;
	select(origin, active);
	self.origin = origin;
	self.active = clamp(active, self.start!, self.end!);
};

const selectAll = (): void => {
	const self = api;
	select(0, Infinity);
	self.active = self.end;
};

const unselect = (): void => {
	const self = api;
	if (self.start !== null) {
		self.selections.count = 0;
		self.selections.length = 0;
		bump();
	}
};

const reselect = (): void => {
	const self = api;
	if (self.focusing && self.start !== null) {
		const { selections } = self;
		const start = self.start;
		const end = self.end ?? start;
		let count = 0;
		for (let i = start; i <= end; i++) {
			const row = rows.value[i];
			if (!row) continue;
			selections[count++] = row as unknown as ParamItemElement;
		}
		selections.count = count;
		bump();
	}
};

/**
 * 列表重建后把选中范围**收敛**到新行集合内（`update()` 末尾调用）。
 *
 * 背景：`update()` 会把 `elements.count` 重置并重建全部行，但 `self.start` / `self.end`
 * 存的是**上一批行**的索引。列表变短后它们就落到范围之外 —— 此时 `elements[i]` 是
 * `undefined`，任何读它的地方都会炸：`edit()` 读 `.dataItem`（2026-10-22 实报
 * `reading 'dataItem'`），`reselect()` 给 undefined 调 `addClass` 同理。
 *
 * 处置：夹到 `[0, count - 1]` 并保持 `start <= end`；列表变空则整体清空选中。
 * 注意这里只做"收敛"，**不改**"列表更新时是否保留选中"的语义 ——
 * 本来会保留的仍然保留，只是不再越界。
 */
const reconcileSelection = (): void => {
	const self = api;
	if (self.start === null) return;
	const { count } = self.elements;
	if (count === 0) {
		unselect();
		self.start = null;
		self.end = null;
		self.origin = null;
		self.active = null;
		self.inserting = false;
		return;
	}
	const last = count - 1;
	const start = clamp(self.start, 0, last);
	const end = clamp(self.end ?? start, 0, last);
	self.start = Math.min(start, end);
	self.end = Math.max(start, end);
	self.origin = clamp(self.origin ?? self.start, self.start, self.end);
	self.active = clamp(self.active ?? self.start, self.start, self.end);
	unselect();
	reselect();
};

const selectUp = (): void => {
	const self = api;
	if (self.start !== null) {
		let index = self.start;
		if (index === self.end) {
			index--;
		}
		select(index);
		scrollToSelection();
	}
};

const selectDown = (): void => {
	const self = api;
	if (self.start !== null) {
		let index = self.end!;
		if (index === self.start) {
			index++;
		}
		select(index);
		scrollToSelection();
	}
};

const selectMultipleUp = (): void => {
	const self = api;
	if (self.start !== null) {
		const i = self.active! - 1;
		if (i >= 0) {
			selectMultiple(i);
		}
		scrollToSelection();
	}
};

const selectMultipleDown = (): void => {
	const self = api;
	if (self.start !== null) {
		const elements = self.elements;
		const count = elements.count;
		const origin = self.origin!;
		const i = self.active! + 1;
		if (i < count - 1 || i === origin) {
			selectMultiple(i);
		}
		scrollToSelection();
	}
};

const scrollToSelection = (): void => {
	const self = api;
	if (self.start !== null) {
		const scrollTop = core.computeSelectionScrollTop(
			el!.scrollTop,
			self.active!,
			self.innerHeight
		);
		if (el!.scrollTop !== scrollTop) {
			el!.scrollTop = scrollTop;
		}
	}
};

const insert = (): void => {
	const self = api;
	if (self.start !== null) {
		self.inserting = true;
		self.object!.target = self;
		self.object!.open();
	}
};

const edit = (): void => {
	const self = api;
	if (self.start !== null) {
		const row = rows.value[self.start];
		if (!row) return;
		self.inserting = row.item === null;
		switch (self.inserting) {
			case true:
				self.object!.target = self;
				self.object!.open();
				break;
			case false:
				self.object!.target = self;
				self.object!.open(self.data![self.start]);
				break;
		}
	}
};

const toggle = (): void => {
	const self = api;
	if (getListConfig(self).togglable && self.start !== null) {
		const { data, start, end } = self;
		const { method, items } = core.collectToggleItems(data!, start, end!);
		if (items.length !== 0) {
			self.history!.save({
				type: 'toggle',
				array: data,
				method: method,
				items: items
			});
			switch (method) {
				case 'enable':
					enableItems(items);
					break;
				case 'disable':
					disableItems(items);
					break;
			}
			update();
			reselect();
			dispatchChangeEvent(el!);
		}
	}
};

const enableItems = (items: ParamDataItem[]): void => {
	core.setItemsEnabled(items, true);
};

const disableItems = (items: ParamDataItem[]): void => {
	core.setItemsEnabled(items, false);
};

const copy = (): void => {
	const self = api;
	const clipboard = getClipboard();
	if (!clipboard) return;
	if (self.start !== null) {
		const data = self.data!;
		const start = self.start;
		const end = self.end! + 1;
		const copies = data.slice(start, end);
		if (copies.length > 0) {
			clipboard.write(self.type!, copies);
		}
	}
};

const paste = (): void => {
	const self = api;
	const clipboard = getClipboard();
	if (!clipboard) return;
	if (self.start !== null) {
		const copies = clipboard.read(self.type!);
		if (copies) {
			const data = self.data!;
			const start = self.start;
			self.history!.save({
				type: 'insert',
				array: data,
				index: start,
				items: copies
			});
			self.object!.onPaste?.(self, copies);
			data.splice(start, 0, ...(copies as ParamDataItem[]));
			update();
			select(start + copies.length);
			scrollToSelection();
			dispatchChangeEvent(el!);
		}
	}
};

const delete_ = (): void => {
	const self = api;
	if (self.start !== null) {
		const data = self.data!;
		const start = self.start;
		const end = self.end! + 1;
		const items = data.slice(start, end);
		if (items.length > 0) {
			self.history!.save({
				type: 'delete',
				array: data,
				index: start,
				items: items
			});
			data.splice(start, end - start);
			update();
			select(start);
			scrollToSelection();
			dispatchChangeEvent(el!);
		}
	}
};

const undo = (): void => {
	const self = api;
	if (!self.dragging && self.history!.canUndo()) {
		self.history!.restore('undo');
	}
};

const redo = (): void => {
	const self = api;
	if (!self.dragging && self.history!.canRedo()) {
		self.history!.restore('redo');
	}
};

const save = (): void => {
	const self = api;
	const item = self.object!.save();
	if (item === undefined) {
		return;
	}
	const start = self.start;
	if (start !== null) {
		const data = self.data!;
		const length = data.length;
		switch (self.inserting) {
			case true:
				self.history!.save({
					type: 'insert',
					array: data,
					index: start,
					items: [item]
				});
				data.splice(start, 0, item as ParamDataItem);
				update();
				select(start + data.length - length);
				break;
			case false:
				self.history!.save({
					type: 'replace',
					array: data,
					index: start,
					swap: data[start]
				});
				data[start] = item as ParamDataItem;
				update();
				select(start);
				break;
		}
		scrollToSelection();
		dispatchChangeEvent(el!);
	}
};

const clearElements = (start: number): void => {
	core.clearElements(api.elements, start);
};

const clear = (): HTMLElement => {
	const self = api;
	unselect();
	rows.value = [];
	range.value = { start: 0, end: 0 };
	self.start = null;
	self.data = null;
	self.end = null;
	self.history!.reset();
	clearElements(0);
	self.elements.count = 0;
	self.elements.start = -1;
	self.elements.end = -1;
	self.elements.head = null;
	self.elements.foot = null;
	updateHeadAndFoot();
	bump();
	return el!;
};

const listFocus = (_event: Event): void => {
	const self = api;
	if (!self.focusing) {
		self.focusing = true;
		bump();
		if (self.start !== null) reselect();
		else select(0);
	}
};

const listBlur = (_event: Event): void => {
	const self = api;
	if (self.dragging) {
		windowPointerup(self.dragging);
	}
	if (self.focusing) {
		let element: Node | null = el!;
		while ((element = element.parentNode)) {
			if (element.nodeType !== Node.ELEMENT_NODE) {
				continue;
			}
			if ((element as HTMLElement).classList.contains('window-frame')) {
				if (hasClass(element as HTMLElement, 'blur')) {
					return;
				} else {
					break;
				}
			}
		}
		self.focusing = false;
		bump();
		unselect();
	}
};

const keydown = (event: KeyboardEvent): void => {
	const self = api;
	if (cmdOrCtrlKey(event)) {
		switch (event.code) {
			case 'KeyX':
				copy();
				delete_();
				break;
			case 'KeyC':
				copy();
				break;
			case 'KeyV':
				paste();
				break;
			case 'KeyA':
				selectAll();
				break;
			case 'KeyZ':
				if (!macRedoKey(event)) {
					undo();
					break;
				}
			case 'KeyY':
				redo();
				break;
			case 'ArrowUp':
				el!.scrollTop -= 20;
				break;
			case 'ArrowDown':
				el!.scrollTop += 20;
				break;
			default:
				return;
		}
		event.stopImmediatePropagation();
	} else {
		switch (event.code) {
			case 'Space':
				event.preventDefault();
				return;
			case 'Enter':
			case 'NumpadEnter':
				if (self.start !== null) {
					event.stopPropagation();
					if (self.start === self.end) {
						edit();
					}
				}
				break;
			case 'Insert':
				insert();
				break;
			case 'Slash':
				toggle();
				break;
			case 'Delete':
				delete_();
				break;
			case 'ArrowUp':
				event.preventDefault();
				if (event.shiftKey) selectMultipleUp();
				else selectUp();
				break;
			case 'ArrowDown':
				event.preventDefault();
				if (event.shiftKey) selectMultipleDown();
				else selectDown();
				break;
			default:
				return;
		}
		event.stopImmediatePropagation();
	}
};

const pointerdown = (event: PointerEvent): void => {
	const self = api;
	if (self.dragging) {
		return;
	}
	const resolveIndex = (target: EventTarget | null): number | undefined => {
		if (target === el) {
			if (el && isInContent(el, event)) return self.elements.count - 1;
			return undefined;
		}
		const element = target as HTMLElement | null;
		const row = element?.closest?.('.param-item') as HTMLElement | null;
		if (!row || !el?.contains(row)) return undefined;
		const index = readElement(row);
		return typeof index === 'number' ? index : undefined;
	};
	const index = resolveIndex(event.target);
	if (index === undefined || index < 0) return;
	const row = rows.value[index];
	if (!row) return;
	switch (event.button) {
		case 0: {
			if (event.shiftKey && self.start !== null) {
				selectMultiple(index);
			} else {
				select(index);
			}
			self.dragging = event;
			(event as DragEventState).mode = 'select';
			(event as DragEventState).itemIndex = index;
			(event as DragEventState).itemHeight = row.element?.clientHeight ?? 20;
			dragActive.value = true;
			self.scrollListener.addScrollListener('vertical', 2, true, () => {
				windowPointermove((event as DragEventState).latest!);
			});
			break;
		}
		case 2: {
			if (!isSelected(index)) {
				select(index);
			}
			break;
		}
	}
};

const pointerup = (event: PointerEvent): void => {
	const self = api;
	if (self.dragging) {
		return;
	}
	switch (event.button) {
		case 2:
			if (self.start !== null && document.activeElement === el) {
				const row = rows.value[self.start];
				const valid = !!row?.item;
				const editable = !!row && self.start === self.end;
				const pastable = !!getClipboard()?.has(self.type!);
				const allSelectable = (self.data?.length ?? 0) > 0;
				const undoable = self.history!.canUndo();
				const redoable = self.history!.canRedo();
				const get = getLocalize() ?? ((key: string) => key);
				const menuItems: MenuItem[] = [
					{
						label: get('edit'),
						accelerator: 'Enter',
						enabled: editable,
						click: () => {
							edit();
						}
					},
					{
						label: get('insert'),
						accelerator: 'Insert',
						click: () => {
							insert();
						}
					},
					{
						type: 'separator'
					},
					{
						label: get('cut'),
						accelerator: getCtrl('X'),
						enabled: valid,
						click: () => {
							copy();
							delete_();
						}
					},
					{
						label: get('copy'),
						accelerator: getCtrl('C'),
						enabled: valid,
						click: () => {
							copy();
						}
					},
					{
						label: get('paste'),
						accelerator: getCtrl('V'),
						enabled: pastable,
						click: () => {
							paste();
						}
					},
					{
						label: get('delete'),
						accelerator: 'Delete',
						enabled: valid,
						click: () => {
							delete_();
						}
					},
					{
						label: get('selectAll'),
						accelerator: getCtrl('A'),
						enabled: allSelectable,
						click: () => {
							select(0, Infinity);
						}
					},
					{
						label: get('undo'),
						accelerator: getCtrl('Z'),
						enabled: undoable,
						click: () => {
							undo();
						}
					},
					{
						label: get('redo'),
						accelerator: getCtrl('Y'),
						enabled: redoable,
						click: () => {
							redo();
						}
					}
				];
				if (getListConfig(self).togglable) {
					menuItems.splice(2, 0, {
						label: get('toggle'),
						accelerator: '/',
						enabled: valid,
						click: () => {
							toggle();
						}
					});
				}
				getMenuPopup()?.(
					{
						x: event.clientX,
						y: event.clientY
					},
					menuItems
				);
			}
			break;
	}
};

/**
 * 双击 = 编辑**指针下面那一行**，而不是"编辑当前选中"。
 *
 * 早先这里只看 `self.start === self.end` 就调 `edit()`：一旦选中索引陈旧或落在空列表的
 * `-1` 上，`edit()` 的兜底会直接早退 —— 用户看到的就是"双击没反应"（2026-10-22 实报）。
 * `doubleclick` 事件由 `attachDoubleclick` 从第二次 `pointerdown` 合成，`target` 就是被点的行。
 */
const doubleclick = (event: Event): void => {
	const self = api;
	const target = event.target as HTMLElement | null;
	const row = target?.closest?.('.param-item') as ParamItemElement | null;
	if (row && el!.contains(row)) {
		const index = readElement(row);
		if (typeof index === 'number' && index >= 0 && index < self.elements.count) {
			if (self.start !== index || self.end !== index) select(index);
			edit();
			return;
		}
	}
	if (self.start !== null && self.start === self.end) {
		edit();
	}
};

const windowPointerup = (event: PointerEvent): void => {
	const self = api;
	const { dragging } = self;
	if (dragging && relate(dragging, event)) {
		if (dragging.mode === 'select') {
			self.scrollListener.removeScrollListener();
		}
		self.dragging = null;
		dragActive.value = false;
	}
};

const windowPointermove = (event: PointerEvent): void => {
	const self = api;
	const { dragging } = self;
	if (dragging && relate(dragging, event)) {
		if (dragging.mode === 'select') {
			dragging.latest = event;
			const elements = self.elements;
			const count = elements.count;
			if (count > 0) {
				const pt = self.paddingTop;
				const { itemHeight } = dragging;
				const { y } = getRelativeCoords(event, el!);
				const index = core.computeDragSelectIndex(y, pt, itemHeight!, count);
				if (dragging.itemIndex !== index) {
					dragging.itemIndex = index;
					selectMultiple(index);
				}
			}
		}
	}
};

useEventListener(window, 'pointerup', (event) => windowPointerup(event as PointerEvent), {
	enabled: dragActive
});
useEventListener(window, 'pointermove', (event) => windowPointermove(event as PointerEvent), {
	enabled: dragActive
});

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => {
	el!.addEventListener(type, listener as EventListener, options);
};

defineExpose(api);

/**
 * 根元素上的 `change`（内层控件冒泡上来的原生 change）：读当前值并转发为组件事件。
 */
const onSelfChange = (): void => {
	const value = api.data;
	emit('change', value);
	emit('update:modelValue', value);
};

onMounted(() => {
	const host = root.value as ParamListElement | null;
	if (!host) return;
	el = host;
	// 暴露对象补上根元素：editor 包装层与窗口节点表都从这里取 host（defineExpose 捕获的是引用）
	(api as ParamListElement & { root: HTMLElement | null }).root = host;

	attachStateAccessors(api);
	api.object = null;
	api.type = null;
	api.data = null;
	api.elements = Object.assign([], {
		versionId: 0,
		count: 0,
		start: -1,
		end: -1,
		head: null,
		foot: null
	});
	api.selections = Object.assign([], { count: 0 });
	api.start = null;
	api.end = null;
	api.origin = null;
	api.active = null;
	api.flexible = props.flexible || host.hasAttribute('flexible');
	api.inserting = false;
	api.focusing = false;
	api.dragging = null;
	api.history = null;
	getListConfig(api).togglable = false;
	Object.defineProperty(api, 'togglable', {
		configurable: true,
		get: () => getListConfig(api).togglable,
		set: (value: boolean | undefined) => {
			getListConfig(api).togglable = value;
		}
	});
	api.height = undefined;
	api._paddingTop = undefined;
	Object.defineProperty(api, 'innerHeight', {
		configurable: true,
		get: getInnerHeight
	});
	Object.defineProperty(api, 'paddingTop', {
		configurable: true,
		get: getPaddingTop
	});
	api.scrollListener = attachScrollListener(host);
	attachDoubleclick(host, doubleclick);
	// 元素上不再挂方法：外部宿主经 defineExpose(api) 使用，host 只做 DOM。
	Object.assign(api, {
		bind,
		read,
		write,
		update,
		resize,
		updateFlexibleHeight,
		updateHeadAndFoot,
		updateOnResize,
		select,
		selectMultiple,
		selectAll,
		unselect,
		reselect,
		selectUp,
		selectDown,
		selectMultipleUp,
		selectMultipleDown,
		scrollToSelection,
		insert,
		edit,
		toggle,
		enableItems,
		disableItems,
		copy,
		paste,
		delete: delete_,
		undo,
		redo,
		save,
		clearElements,
		clear,
		listFocus,
		listBlur,
		keydown,
		pointerdown,
		pointerup,
		doubleclick,
		windowPointerup,
		windowPointermove,
		on
	});
	watch(
		() => props.modelValue,
		(value) => {
			if (value !== undefined && api.object) {
				write(value as (ParamDataItem | null)[]);
			}
		},
		{ immediate: true }
	);
});
const visibleRows = computed<ParamRow[]>(() =>
	rows.value.slice(range.value.start, range.value.end)
);

const isSelected = (index: number): boolean => {
	const self = api;
	const start = self.start;
	const end = self.end;
	return Boolean(
		self.focusing && start !== null && end !== null && index >= start && index <= end
	);
};

const rowClasses = (row: ParamRow): unknown[] => {
	void viewVersion.value;
	return [...row.classes, { selected: isSelected(row.index) }];
};

const rowStyle = (row: ParamRow): Record<string, string> => {
	const style: Record<string, string> = {};
	const { start, end } = range.value;
	if (end > start) {
		if (row.index === start) style.marginTop = `${headFoot.value.marginTop}px`;
		if (row.index === end - 1) style.marginBottom = `${headFoot.value.marginBottom}px`;
	}
	return style;
};

const syncRowSegments = (row: ParamRow, target: HTMLElement): void => {
	const segments = [row.first, row.second];
	if (!segments.some((segment) => segment?.element)) return;
	let childIndex = 0;
	for (const segment of segments) {
		if (!segment) continue;
		if (segment.element) {
			const desired = target.children[childIndex] ?? null;
			if (desired !== segment.element) target.insertBefore(segment.element, desired);
		}
		childIndex++;
	}
};

const bindRow = (row: ParamRow, target: unknown): void => {
	if (!(target instanceof HTMLElement)) return;
	row.element = target;
	Object.defineProperty(target, 'dataValue', {
		configurable: true,
		get: () => row.index
	});
	Object.defineProperty(target, 'dataItem', {
		configurable: true,
		get: () => row.item
	});
	syncRowSegments(row, target);
};
</script>

<template>
	<div
		ref="root"
		class="param-list"
		:id="props.id"
		tabindex="0"
		@scroll="resize"
		@focus="listFocus"
		@blur="listBlur"
		@keydown="keydown"
		@pointerdown="pointerdown"
		@pointerup="pointerup"
		@change="onSelfChange"
	>
		<div
			v-for="row in visibleRows"
			:key="row.key"
			class="param-item"
			:class="rowClasses(row)"
			:style="rowStyle(row)"
			:ref="(target) => bindRow(row, target)"
		>
			<template v-if="row.kind === 'single'">{{ row.text }}</template>
			<template v-else>
				<div v-if="!row.first?.element" class="text-0-of-2" :class="row.first?.class">
					{{ row.first?.content }}
				</div>
				<div v-if="!row.second?.element" class="text-1-of-2" :class="row.second?.class">
					{{ row.second?.content }}
				</div>
			</template>
		</div>
	</div>
</template>

<style module lang="scss">
:global(:where(.param-list)) {
	display: block;
	width: 100%;
	height: 100%;
	overflow-x: hidden;
	overflow-y: auto;
	font-family: var(--font-family-mono);
	background-color: var(--input-background);
	border-top: var(--input-border-dark);
	border-left: var(--input-border-light);
	border-right: var(--input-border-light);
	border-bottom: var(--input-border-light);
	border-radius: 2px;
	user-select: none;
}

:global(:where(.param-item)) {
	display: flex;
	position: relative;
	padding: 0 10px;
	height: 20px;
	line-height: 20px;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.param-item.selected)) {
	color: var(--ym-color-on-primary);
	background-color: var(--ym-color-selected);
}

:global(:where(.param-item.one-column)) {
	display: block;
	overflow: hidden;
	text-overflow: ellipsis;
}

:global(:where(.text-0-of-2, .text-1-of-2)) {
	width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	pointer-events: none;
}

:global(:where(.param-item.invalid, .text-0-of-2.invalid, .text-1-of-2.invalid)) {
	color: var(--text-color-error);
}

:global(:where(.param-item.weak, .text-0-of-2.weak, .text-1-of-2.weak)) {
	color: var(--text-color-disabled);
}

:global(
	:where(.param-item.weak.selected, .selected > .text-0-of-2.weak, .selected > .text-1-of-2.weak)
) {
	color: var(--text-color-accelerator-selected);
}

:global(:where(.script-edit-button)) {
	flex-shrink: 0;
	margin-right: -10px;
	width: 20px;
	text-align: center;
	font-size: 1.2em;
	font-family: var(--font-family-symbol);
	color: var(--text-color-disabled);
}

:global(:where(.selected > .script-edit-button)) {
	color: var(--text-color-accelerator-selected);
}

:global(:where(.script-edit-button:hover)) {
	color: var(--text-color-rename);
}

:global(:where(.param-list.dragover)) {
	border-color: var(--input-border-color-focus);
}

:global(:where(.param-item:not(.selected):hover)) {
	background-color: var(--list-item-background-hover);
}

:global(:where(.array-index)) {
	padding-right: 10px;
	pointer-events: none;
	color: var(--text-color-disabled);
}

:global(:where(.selected > .array-index)) {
	color: var(--text-color-accelerator-selected);
}

:global(:where(.array-value)) {
	flex-grow: 1;
	overflow: hidden;
	text-overflow: ellipsis;
	pointer-events: none;
}
</style>
