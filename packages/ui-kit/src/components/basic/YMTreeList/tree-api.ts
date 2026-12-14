import { h, render } from 'vue';
import type { ControlPair } from '../../../utils/control-pair';
import { type YamiElementApi } from '../../../utils/element-contract';
import { elementDataOf } from '../../../utils/element-data';
import { getListConfig } from '../../../utils/list-config';
import {
	hideDragImage,
	clamp,
	addClass,
	removeClass,
	hasClass,
	hide,
	show,
	seek,
	rect,
	hasScrollBar,
	debounce,
	dispatchChangeEvent,
	dispatchUpdateEvent,
	attachDoubleclick
} from '../../../utils/dom';
import { Timer } from '../../../utils/timer';
import { type CommonListLike, commonListUpdateHeadAndFoot } from '../../../utils/common-list';
import {
	createDragAndDropHintElement,
	type DragAndDropHintPair
} from '../../business/YMDragAndDropHint/drag-and-drop-hint-api';
import { createTreeCore, type NodeElement, type TreeItem, type TreeShapeNode } from './tree-core';
import {
	createTreeRenderState,
	flattenRows,
	computeWindow,
	setItemClass,
	setItemText,
	isItemRendered,
	bindRowElement,
	rowElementOf,
	rowKeyOf,
	stateOfItem,
	ROW_HEIGHT,
	type TreeRenderState
} from './tree-render';

const treeCore = createTreeCore();

interface TreeListElementData {
	keyword: RegExp | null;
	timer: Timer;
	/** 列表曾经进入过文档：之后整个窗口被卸载/HMR 替换时不要再推渲染。 */
	everConnected?: boolean;
	dragging: TreeListDragEvent | null;
	selections: TreeItem[];
}
const treeData = (el: unknown): TreeListElementData =>
	elementDataOf<TreeListElementData>(elementOf(el));

/** 句柄与元素都能取到同一份元素数据（数据按元素 key，句柄只是门面）。 */
const elementOf = (target: unknown): unknown =>
	target instanceof Element
		? target
		: ((target as { element?: unknown } | null)?.element ?? target);

/** 行元素（`NodeElement`）上的字段同样走元素数据（`nodeIcon`/`textNode` 已从 DATA_FIELDS 摘除） */
const rowData = (el: unknown): NodeElement => elementDataOf<NodeElement>(el);

/** `?.` 兼容视图——null/undefined 时返回 undefined（`elementDataOf` 遇到 null 会抛 WeakMap key 错） */
const rowDataOrUndefined = (el: unknown): NodeElement | undefined =>
	el == null ? undefined : rowData(el);

/**
 * 行点击目标归一：把事件目标收窄成「它所属的行元素」。
 * 列元素里的按钮不归一：点击不应改变选中。
 */
const rowTargetOf = (target: EventTarget | null | undefined): NodeElement | null => {
	const element = target as Element | null | undefined;
	if (element == null || typeof element.closest !== 'function') return null;
	if (element.closest('.tree-node-extras') !== null) return null;
	return (element.closest('.node-item') as NodeElement | null) ?? null;
};

/** 拖拽指示器（`DragAndDropHintApi` 本身就是 HTMLElement）的元素数据：`target` 指向当前命中行 */
const hintData = (el: unknown): { target: HTMLElement | null } =>
	elementDataOf<{ target: HTMLElement | null }>(el);

const renderStateOf = (list: TreeListHost | null | undefined): TreeRenderState | undefined =>
	list?.renderState;

export interface TreeListRowApi<T = unknown> {
	/** 行总数（全部数据行，与虚拟窗口无关） */
	rowCount(): number;
	/** 第 index 行对应的 item（窗口外同样可取） */
	rowItemAt(index: number): T | undefined;
	/** item 的行号（不在列表内返回 -1） */
	rowIndexOf(item: T): number;
}

export const setTreeItemClass = (item: unknown, className: string, on = true): void => {
	const state = stateOfItem(item as TreeItem);
	if (state !== undefined) setItemClass(state, item as TreeItem, className, on);
};

export const setTreeItemText = (item: unknown, text: string): void => {
	const state = stateOfItem(item as TreeItem);
	if (state !== undefined) setItemText(state, item as TreeItem, text);
};

export const isTreeItemRendered = (item: unknown): boolean => {
	const state = stateOfItem(item as TreeItem);
	if (state === undefined) return false;
	return isItemRendered(state, item as TreeItem);
};

/**
 * 消费方 API（步骤 5b）：取某 item 当前**已物化**的行元素；窗口外 / 未渲染返回 undefined。
 */
export const treeRowElement = (item: unknown): HTMLElement | undefined =>
	rowElementOf(item as TreeItem);

export const treeItemOf = <T = unknown>(target: unknown): T | undefined => {
	const element = rowTargetOf(target as EventTarget | null);
	if (element === null) return undefined;
	return rowData(element).item as T | undefined;
};

export const treeListOfItem = (item: unknown): unknown => stateOfItem(item as TreeItem)?.owner;

/** 渲染模式无关的行 API：走 `rowCount/rowItemAt/rowIndexOf`，覆盖窗口外行。 */
const listHandleOrSelf = (target: unknown): unknown => treeListHandleOf(target) ?? target;

export const treeRowCount = (list: unknown): number => {
	const target = listHandleOrSelf(list) as { rowCount?: () => number };
	return typeof target?.rowCount === 'function' ? target.rowCount() : 0;
};

export const treeRowItemAt = <T>(list: unknown, index: number): T | undefined => {
	const target = listHandleOrSelf(list) as { rowItemAt?: (i: number) => T | undefined };
	return typeof target?.rowItemAt === 'function' ? target.rowItemAt(index) : undefined;
};

export const treeRowIndexOf = (list: unknown, item: unknown): number => {
	const target = list as { rowIndexOf?: (i: unknown) => number };
	return typeof target.rowIndexOf === 'function' ? target.rowIndexOf(item) : -1;
};

/** 列表归属反查：行归属登记（`stateOfItem(item).owner`） */
export const treeOwnerListOf = (item: unknown): unknown => treeListOfItem(item);

const isSSR = typeof document === 'undefined';

const renderElement = (vnode: ReturnType<typeof h>): HTMLElement => {
	if (isSSR) throw new Error('[tree-api] renderElement 需要 DOM 环境');
	const host = document.createElement('div');
	render(vnode, host);
	const element = host.firstElementChild as HTMLElement;
	host.removeChild(element);
	return element;
};

type TextBox = HTMLDivElement & {
	input: HTMLInputElement;
	hiddenNodes: HTMLElement[] | null;
	lastText: string;
	read: () => string;
	write: (value: string) => void;
	getFocus: (mode: string | null) => HTMLInputElement;
	fitContent: () => void;
};

/** 重命名文本框的创建体：首次访问时惰性调用，无 DOM 时明确抛错。 */
const createTextBox = (): TextBox => {
	const textBox = document.createElement('div') as TextBox;
	addClass(textBox, 'text-box');
	addClass(textBox, 'node-list-text-box');
	const input = document.createElement('input');
	addClass(input, 'text-box-input');
	addClass(input, 'node-list-text-box-input');
	input.type = 'text';
	textBox.appendChild(input);
	textBox.input = input;
	const textBoxData = elementDataOf<{ hiddenNodes: HTMLElement[] | null; lastText: string }>(
		textBox
	);
	textBoxData.hiddenNodes = null;
	textBoxData.lastText = '';

	textBox.read = function (): string {
		return input.value;
	};

	textBox.write = function (value: string): void {
		input.value = value;
	};

	textBox.getFocus = function (mode: string | null): HTMLInputElement {
		input.focus();
		switch (mode) {
			case 'all':
				input.select();
				input.scrollLeft = 0;
				break;
			case 'end':
				input.setSelectionRange(input.value.length, input.value.length);
				input.scrollLeft = input.scrollWidth;
				break;
		}
		return input;
	};

	textBox.fitContent = function (): void {
		const value = input.value;
		const span = document.createElement('span');
		span.style.position = 'absolute';
		span.style.visibility = 'hidden';
		span.style.whiteSpace = 'pre';
		span.textContent = value || ' ';
		document.body.appendChild(span);
		const width = span.getBoundingClientRect().width + 8;
		span.remove();
		input.style.width = `${width}px`;
	};

	textBox.addEventListener('keydown', function (this: HTMLElement, event: KeyboardEvent) {
		event.stopPropagation();
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter':
			case 'Escape': {
				const item = this.parentNode as HTMLElement & { parentNode: HTMLElement };
				const list = item.parentNode;
				(this as HTMLDivElement & { input: HTMLInputElement }).input.blur();
				list.focus();
				break;
			}
		}
	});

	textBox.addEventListener('input', function (this: HTMLDivElement & { fitContent: () => void }) {
		this.fitContent();
	});

	textBox.addEventListener('select', (event: Event) => {
		event.stopPropagation();
	});

	textBox.addEventListener('change', (event: Event) => {
		event.stopPropagation();
	});

	input.addEventListener('blur', () => {
		textBox.dispatchEvent(new FocusEvent('blur'));
	});

	textBox.addEventListener('blur', function (this: TextBox) {
		const element = this.parentNode as HTMLElement;
		const list = treeListHandleOf(element.parentNode);
		const item = rowData(element).item!;
		const name = this.read().trim();
		const boxData = elementDataOf<{ hiddenNodes: HTMLElement[] | null; lastText: string }>(
			this
		);
		for (const node of boxData.hiddenNodes ?? []) {
			removeClass(node, 'hidden');
		}
		boxData.hiddenNodes = null;
		this.remove();
		const last = item.name;
		if (last !== name) {
			item.name = name;
			list?.updateItemName(item);
			if (list?.recordEventEnabled) {
				const record: ValueEvent = new Event('record') as ValueEvent;
				const response = {
					type: 'rename',
					item: item,
					oldValue: last,
					newValue: name
				};
				record.value = response;
				list.dispatchEvent(record);
			}
			dispatchChangeEvent(element.parentNode as HTMLElement);
		} else {
			rowData(element).textNode!.nodeValue = boxData.lastText;
		}
	});

	return textBox;
};

let textBoxInstance: TextBox | null = null;

const listContaining = (
	nodes: readonly TreeItem[] | null | undefined,
	item: TreeItem
): TreeItem[] | null => {
	if (!nodes) return null;
	if ((nodes as TreeItem[]).includes(item)) return nodes as TreeItem[];
	for (const node of nodes) {
		if (!Array.isArray(node.children)) continue;
		const found = listContaining(node.children, item);
		if (found) return found;
	}
	return null;
};

export const treeListStatics = {
	createParents: (items: object[], parent: object | null): void => {
		treeCore.createParents(items as TreeShapeNode[], parent as TreeShapeNode | null);
	},

	deleteCaches: (data: object[] & { initialized?: unknown }): void => {
		treeCore.deleteCaches(data as TreeShapeNode[] & { initialized?: unknown });
	},

	get textBox(): TextBox {
		if (textBoxInstance) {
			return textBoxInstance;
		}
		if (isSSR) {
			throw new Error('[tree-api] textBox 需要 DOM 环境');
		}
		textBoxInstance = createTextBox();
		return textBoxInstance;
	}
};

export interface TreeListApiOptions {
	getMenuState?: () => string;
	renderNodeExtras?: (item: TreeItem, container: HTMLElement) => void;
	renderNodeIcon?: (item: TreeItem, container: HTMLElement) => void;
}

export interface TreeListElementApi extends YamiElementApi {
	read<T = unknown>(): T | null;
	update(): void;
	refresh(): void;
	resize(): void;
	select(...args: unknown[]): void;
	insert(...args: unknown[]): unknown;
	delete(...args: unknown[]): unknown;
	clear(): unknown;
	on(...args: unknown[]): unknown;
	rename(...args: unknown[]): unknown;
	parseName(...args: unknown[]): unknown;
	deleteNode(...args: unknown[]): unknown;
	display: string;
	/** 菜单状态查询——由宿主经选项注入，树列表在弹右键菜单前据此避让 */
	getMenuState(): string;
	[k: string]: unknown;
}

type ValueEvent = Event & { value: unknown };

type PopupEvent = Event & { value: unknown; clientX: number; clientY: number };

type TreeListDragEvent = DragEvent & {
	offsetY?: number;
	hint?: DragAndDropHintPair;
};

/**
 * 树列表的**宿主句柄**：方法在这里，元素只作 `element` 字段。
 *
 * 方法体里仍写 `this.scrollTop` / `this.addEventListener` —— 这些成员在句柄原型上**转发到
 * `element`**（见 `listHandleProto`），于是「元素当 this」的旧写法不用整段改写，而元素上
 * 不再挂方法。元素数据与列表配置仍按 `element` 作 WeakMap key，消费方（spec、窗口模块）
 * 拿元素读数据的行为不变。
 *
 * **刻意不继承 `TreeListElementApi`**：那个对外契约带 `[k: string]: unknown` 索引签名（消费方要的宽松兜底），
 * 继承它等于让"没声明的成员"继续静默通过——那份宽松正是这里要收窄掉的东西。
 */
export interface TreeListHost {
	/** 宿主根元素（DOM 只作宿主：方法不挂在它上面） */
	readonly element: HTMLElement;
	data: TreeItem[] | null;
	root: TreeItem | null;
	display: string;
	searchResults: TreeItem[] | null;
	renderState: TreeRenderState;
	rowHeight: number;
	readonly innerHeight: number;
	_searchNodesDebounced?: (keyword: string | RegExp) => void;
	elements: CommonListLike['elements'];

	recordEventEnabled: boolean;
	selectEventEnabled: boolean;
	unselectEventEnabled: boolean;
	popupEventEnabled: boolean;
	openEventEnabled: boolean;
	updateEventEnabled: boolean;

	// DOM 面：转发到 element（方法体沿用元素写法）
	scrollTop: number;
	readonly clientHeight: number;
	readonly scrollHeight: number;
	textContent: string | null;
	readonly parentNode: ParentNode | null;
	tabIndex: number;
	contains(other: Node | null): boolean;
	addEventListener<E extends Event = Event>(
		type: string,
		listener: (event: E) => void,
		options?: boolean | AddEventListenerOptions
	): void;
	removeEventListener<E extends Event = Event>(
		type: string,
		listener: (event: E) => void,
		options?: boolean | EventListenerOptions
	): void;
	scroll(options?: ScrollToOptions): void;
	scroll(x: number, y: number): void;
	dispatchEvent(event: Event): boolean;
	focus(): void;
	hasAttribute(name: string): boolean;
	getAttribute(name: string): string | null;
	setAttribute(name: string, value: string): void;

	bind(getter: () => readonly unknown[] | null | undefined): TreeListHost;
	read(): TreeItem | null;
	update(): void;
	refresh(): void;
	resize(): void;
	select(item: object | null | undefined): void;
	selectWithNoEvent(item: object | null | undefined): void;
	unselect(item?: object): void;
	unselectIn(item: object): void;
	selectRelative(direction: string): void;
	expandSelection(): void;
	expandToSelection(update?: boolean): void;
	expandToItem(item: object | null | undefined, update?: boolean): void;
	open(item: object | null | undefined): void;
	clear(): TreeListHost;
	on<E extends Event = Event>(
		type: string,
		listener: (event: E) => void,
		options?: boolean | AddEventListenerOptions
	): void;

	addNodeTo(sItem: object, dItem?: object | null, insertBefore?: boolean): void;
	deleteNode(item: object): void;
	removeItemTo(sItem: object, dItem: object | null | undefined): void;
	removeItemToInsert(sItem: object, dItem: object | null | undefined): void;
	contain(node: unknown, target: object | null | undefined): boolean;
	getItemByProperties(properties: object): TreeItem | undefined;
	generateUniqueName(item: object): string;
	generateCopyName(item: object): string;
	updateItemName(item: object): void;
	updateNodeElement(...args: unknown[]): unknown;
	updateHeadAndFoot(): void;
	initialize(): void;

	rename(item: object): void;
	renameNode(item: object | null, newName: string): void;
	restore(operation: string, response: { type: string; [k: string]: unknown }): void;
	duplicate(item: object): void;
	cancelRenaming(): void;
	parseName(item: object): string;
	createIcon(item: object): HTMLElement;

	searchNodes(keyword: string | RegExp): void;
	searchNodesAlgorithm(data: object[], keyword: RegExp, list: object[]): void;

	syncRenderRows(overrideRows?: unknown): void;
	syncRenderWindow(): void;
	rowCount(): number;
	rowItemAt(index: number): TreeItem | undefined;
	rowIndexOf(item: object): number;
	scrollToSelection(mode?: string): void;
	scrollToHome(): void;
	scrollToEnd(): void;
	pageUp(select: boolean): void;
	pageDown(select: boolean): void;
	getElementIndexOfSelection(defIndex: number): number;

	setItemClass(item: object, className: string, on?: boolean): void;
	bindRow(item: object, el: unknown): void;
	bindNodeIcon(item: object, el: HTMLElement): void;
	bindNodeExtras(item: object, el: HTMLElement): void;
	applyRowUpdaters(): void;

	keydown(event: KeyboardEvent): void;
	pointerdown(event: PointerEvent): void;
	pointerup(event: PointerEvent): void;
	doubleclick(event: MouseEvent): void;
	dragstart(event: TreeListDragEvent): void;
	dragend(event?: DragEvent): void;
	dragenter(event: DragEvent): void;
	dragleave(event: DragEvent): void;
	dragover(event: DragEvent): void;
	drop(event: DragEvent): void;
	dataChange(event: Event): void;
	dragListeners: {
		dragenter: (event: DragEvent) => void;
		dragleave: (event: DragEvent) => void;
		dragover: (event: DragEvent) => void;
		drop: (event: DragEvent) => void;
	};

	renderNodeExtras?: (item: TreeItem, container: HTMLElement) => void;
	renderNodeIcon?: (item: TreeItem, container: HTMLElement) => void;
	/** 由宿主经选项注入（`attachApi`），弹右键菜单前据此避让 */
	getMenuState(): string;
}

export const treeListPrototype: Record<string, (this: TreeListHost, ...args: never[]) => unknown> =
	{
		bind: function (this: TreeListHost, getter: () => TreeItem[]): TreeListHost {
			return Object.defineProperty(this, 'data', {
				get: getter,
				configurable: true
			}) as TreeListHost;
		},

		read: function (this: TreeListHost): TreeItem | null {
			const selections = treeData(this).selections;
			return selections.length === 1 ? selections[0] : null;
		},

		initialize: function (this: TreeListHost): void {
			const data = this.data as TreeItem[] & { initialized?: unknown };
			if (data && !data.initialized) {
				treeListStatics.createParents(data, this.root as TreeItem | null);
				Object.defineProperty(data, 'initialized', {
					configurable: true,
					value: true
				});
			}
		},

		update: function (this: TreeListHost): void {
			this.syncRenderRows();
			if (this.updateEventEnabled) {
				dispatchUpdateEvent(this.element);
			}
		},

		refresh: function (this: TreeListHost): void {
			this.update();
		},

		resize: function (this: TreeListHost): void {
			(this as { syncRenderWindow: () => void }).syncRenderWindow();
		},

		updateHeadAndFoot: function (this: TreeListHost): void {
			return commonListUpdateHeadAndFoot(this);
		},

		searchNodes: function (this: TreeListHost, keyword: string | RegExp): void {
			const { data } = this;
			if (!data) return;
			if (keyword instanceof RegExp || (keyword as string).length !== 0) {
				if (this.display === 'normal') {
					this.display = 'search';
				}
				if (typeof keyword === 'string') {
					keyword = keyword.replace(/[(){}\\^$*+?.|[\]]/g, '\\$&');
					keyword = new RegExp(keyword, 'i');
				}
				this.searchNodesAlgorithm(
					data,
					(treeData(this).keyword = keyword as RegExp),
					(this.searchResults = [])
				);
			} else {
				if (this.display === 'search') {
					this.display = 'normal';
					treeData(this).keyword = null;
					this.searchResults = [];
				}
			}
			this.update();
		},

		searchNodesDebounced: function (this: TreeListHost, keyword: string | RegExp): void {
			(this._searchNodesDebounced ??= debounce(
				(kw: string | RegExp) => this.searchNodes(kw),
				150
			))(keyword);
		},

		searchNodesAlgorithm: function (
			this: TreeListHost,
			data: TreeItem[],
			keyword: RegExp,
			list: TreeItem[]
		): void {
			treeCore.searchNodesAlgorithm(data, keyword, list);
		},

		createIcon: function (this: TreeListHost, item: TreeItem): HTMLElement {
			const icon = renderElement(
				h('span', {
					class: ['node-icon', item.class === 'folder' ? 'icon-folder' : 'icon-file']
				})
			);
			return icon;
		},

		createText: function (this: TreeListHost, item: TreeItem): Text {
			return document.createTextNode(this.parseName(item));
		},

		parseName: function (this: TreeListHost, item: TreeItem): string {
			return item.name;
		},

		updateItemName: function (this: TreeListHost, item: TreeItem): void {
			const state = renderStateOf(this);
			const derived = state === undefined ? undefined : state.rowData.get(rowKeyOf(item));
			const renderedName =
				state === undefined
					? undefined
					: (state.textOverrides.get(item) ?? this.parseName(item));
			if (derived !== undefined && derived.name === renderedName) return;

			const last = item?.name;
			this.syncRenderRows();
			if (this.display === 'search') {
				const keyword = treeData(this).keyword;
				const name = this.parseName(item);
				if (keyword!.test(last) || keyword!.test(name)) {
					this.searchNodes(treeData(this).keyword!);
				}
			}
		},

		getItemByProperties: function (
			this: TreeListHost,
			properties: object
		): TreeItem | undefined {
			return treeCore.findItemByProperties(this.data as TreeItem[], properties);
		},

		contain: function (
			this: TreeListHost,
			node: unknown,
			target: TreeItem | null | undefined
		): boolean {
			return treeCore.containsItem(node, target);
		},

		renameNode: function (this: TreeListHost, item: TreeItem | null, newName: string): void {
			if (item) {
				item.name = newName;
				this.updateItemName(item);
			}
		},

		resetItemName: function (this: TreeListHost, item: TreeItem | null): void {
			if (item) {
				item.name = this.generateCopyName(item);
				this.updateItemName(item);
			}
		},

		generateUniqueName: function (this: TreeListHost, item: TreeItem): string {
			return treeCore.generateUniqueName(item);
		},

		duplicate: function (this: TreeListHost, item: TreeItem): void {
			const copy = treeCore.cloneNode(item);
			copy.name = this.generateUniqueName(item);
			const index = item.parent!.children!.indexOf(item);
			const next = item.parent!.children![index + 1];
			if (next) {
				this.addNodeTo(copy, next, true);
			} else {
				this.addNodeTo(copy, item.parent);
			}
		},

		addNodeTo: function (
			this: TreeListHost,
			sItem: TreeItem,
			dItem: TreeItem | null | undefined,
			insertBefore: boolean = false
		): void {
			if (!sItem) {
				return;
			}

			let dList: TreeItem[] | null | undefined;
			let dParent: TreeItem | null = null;
			let dIndex = 0;

			const { data } = this;
			if (!dItem) {
				dItem = data as TreeItem[] & TreeItem;
			}
			if ((dItem as unknown) === data) {
				dList = data;
				dIndex = data?.length ?? 0;
				dParent = this.root;
			} else if (dItem!.children && !insertBefore) {
				dList = dItem!.children;
				dIndex = dList.length;
				dParent = dItem!;
			} else {
				dParent = dItem!.parent ?? this.root;
				dList = dParent?.children ?? null;
				if (dList instanceof Array) {
					dIndex = dList.indexOf(dItem!);
				}
			}
			if (dList) {
				const fresh = sItem.parent === undefined;
				dList.splice(dIndex, 0, sItem);
				treeListStatics.createParents([sItem], dParent);
				this.unselect();

				let item = dItem!;
				while (item.parent !== undefined) {
					if (item.expanded === false) {
						item.expanded = true;
					}
					item = item.parent!;
				}

				if (this.recordEventEnabled) {
					const record: ValueEvent = new Event('record') as ValueEvent;
					const response = {
						type: 'create',
						sItem: sItem,
						dItem: dItem,
						insertBefore: insertBefore
					};
					record.value = response;
					this.dispatchEvent(record);
				}

				if (!sItem.parent || fresh) getListConfig(this.element).onCreate?.(sItem);
				this.update();
				this.select(sItem);
				this.scrollToSelection();
				dispatchChangeEvent(this.element);
			}
		},

		deleteNode: function (this: TreeListHost, item: TreeItem): void {
			const declared = item.parent?.children;
			const items =
				declared instanceof Array && declared.includes(item)
					? declared
					: listContaining(this.data, item);
			if (!(items instanceof Array)) {
				return;
			}
			const index = items.indexOf(item);
			if (index === -1) {
				return;
			}
			items.splice(index, 1);

			if (this.recordEventEnabled) {
				const record: ValueEvent = new Event('record') as ValueEvent;
				const response = {
					type: 'delete',
					items: items,
					index: index,
					item: item
				};
				record.value = response;
				this.dispatchEvent(record);
			}

			this.unselectIn(item);
			getListConfig(this.element).onDelete?.(item);
			this.update();
			dispatchChangeEvent(this.element);
		},

		removeItemTo: function (
			this: TreeListHost,
			sItem: TreeItem,
			dItem: TreeItem | null | undefined
		): void {
			if (
				sItem === dItem ||
				(getListConfig(this.element).lockDirectory && dItem === this.root)
			) {
				return;
			}
			const sParent = sItem.parent;
			if (sParent && dItem) {
				const sList = sParent.children!;
				const dList = dItem.children!;
				const sIndex = sList.indexOf(sItem);
				sList.splice(sIndex, 1);
				const dIndex = dList.length;
				dList.splice(dIndex, 0, sItem);
				if (sList === dList && sIndex === dIndex) {
					return;
				}
				if (dItem.expanded === false) {
					dItem.expanded = true;
				}
				if (sItem.parent !== undefined) {
					sItem.parent = dItem;
				}

				if (this.recordEventEnabled) {
					const record: ValueEvent = new Event('record') as ValueEvent;
					const response = {
						type: 'remove',
						item: sItem,
						source: {
							parent: sParent,
							index: sIndex
						},
						destination: {
							parent: dItem,
							index: dIndex
						}
					};
					record.value = response;
					this.dispatchEvent(record);
				}
				this.update();
				getListConfig(this.element).onRemove?.(sItem);
				this.scrollToSelection();
				dispatchChangeEvent(this.element);
			}
		},

		removeItemToInsert: function (
			this: TreeListHost,
			sItem: TreeItem,
			dItem: TreeItem | null | undefined
		): void {
			if (
				sItem === dItem ||
				(getListConfig(this.element).lockDirectory && dItem!.parent === this.root)
			) {
				return;
			}
			const sParent = sItem.parent;
			const dParent = dItem!.parent;
			if (sParent && dParent) {
				const sList = sParent.children!;
				const dList = dParent.children!;
				const sIndex = sList.indexOf(sItem);
				sList.splice(sIndex, 1);
				const dIndex = dList.indexOf(dItem!);
				dList.splice(dIndex, 0, sItem);
				if (sList === dList && sIndex === dIndex) {
					return;
				}
				if (sItem.parent !== undefined) {
					sItem.parent = dParent;
				}

				if (this.recordEventEnabled) {
					const record: ValueEvent = new Event('record') as ValueEvent;
					const response = {
						type: 'remove',
						item: sItem,
						source: {
							parent: sParent,
							index: sIndex
						},
						destination: {
							parent: dParent,
							index: dIndex
						}
					};
					record.value = response;
					this.dispatchEvent(record);
				}
				this.update();
				getListConfig(this.element).onRemove?.(sItem);
				this.scrollToSelection();
				dispatchChangeEvent(this.element);
			}
		},

		restore: function (
			this: TreeListHost,
			operation: string,
			response: { type: string; [k: string]: unknown }
		): void {
			if (this.display === 'search') {
				this.searchResults = [];
			}
			switch (response.type) {
				case 'rename': {
					const { item, oldValue, newValue } = response as {
						type: string;
						item: TreeItem;
						oldValue: string;
						newValue: string;
					};
					if (operation === 'undo') {
						item.name = oldValue;
					} else {
						item.name = newValue;
					}
					this.updateItemName(item);
					this.expandToItem(item);
					if (!this.textContent) {
						this.update();
					}
					this.select(item);
					this.scrollToSelection();
					dispatchChangeEvent(this.element);
					break;
				}
				case 'create': {
					const { sItem, dItem, insertBefore } = response as {
						type: string;
						sItem: TreeItem;
						dItem: TreeItem | null | undefined;
						insertBefore: boolean;
					};
					if (operation === 'undo') {
						const enabled = this.recordEventEnabled;
						this.recordEventEnabled = false;
						this.deleteNode(sItem);
						this.recordEventEnabled = enabled;
					} else {
						const enabled = this.recordEventEnabled;
						this.recordEventEnabled = false;
						this.addNodeTo(sItem, dItem, insertBefore);
						this.recordEventEnabled = enabled;
						getListConfig(this.element).onResume?.(sItem);
					}
					break;
				}
				case 'delete': {
					const { items, index, item } = response as {
						type: string;
						items: TreeItem[];
						index: number;
						item: TreeItem;
					};
					if (operation === 'undo') {
						if (index <= items.length) {
							items.splice(index, 0, item);
							this.unselect();
							this.expandToItem(item, false);
							getListConfig(this.element).onResume?.(item);
						}
					} else {
						if (index < items.length) {
							items.splice(index, 1);
							this.unselectIn(item);
							getListConfig(this.element).onDelete?.(item);
						}
					}

					this.update();
					if (operation === 'undo') this.select(item);
					this.scrollToSelection();
					dispatchChangeEvent(this.element);
					break;
				}
				case 'remove': {
					const { item, source, destination } = response as {
						type: string;
						item: TreeItem;
						source: { parent: TreeItem; index: number };
						destination: { parent: TreeItem; index: number };
					};
					const { parent: sParent, index: sIndex } = source;
					const { parent: dParent, index: dIndex } = destination;
					const sList = sParent.children!;
					const dList = dParent.children!;
					if (operation === 'undo') {
						if (item.parent !== undefined) {
							item.parent = sParent;
						}
						if (sIndex <= sList.length && dIndex < dList.length) {
							dList.splice(dIndex, 1);
							sList.splice(sIndex, 0, item);
							this.expandToItem(item, false);
						}
					} else {
						if (item.parent !== undefined) {
							item.parent = dParent;
						}
						if (dIndex <= dList.length && sIndex < sList.length) {
							sList.splice(sIndex, 1);
							dList.splice(dIndex, 0, item);
							this.expandToItem(item, false);
						}
					}
					this.update();
					this.select(item);
					getListConfig(this.element).onRemove?.(item);
					this.scrollToSelection();
					dispatchChangeEvent(this.element);
					break;
				}
			}
		},

		open: function (this: TreeListHost, item: TreeItem | null | undefined): void {
			if (item && this.openEventEnabled) {
				const open: ValueEvent = new Event('open') as ValueEvent;
				open.value = item;
				this.dispatchEvent(open);
			}
		},

		select: function (this: TreeListHost, item: TreeItem | null | undefined): void {
			if (item instanceof Object && this.read() !== item) {
				this.unselect();
				treeData(this).selections.push(item);
				this.syncRenderRows();
				if (this.selectEventEnabled) {
					const select: ValueEvent = new Event('select') as ValueEvent;
					select.value = this.read();
					this.dispatchEvent(select);
				}
			}
		},

		selectWithNoEvent: function (this: TreeListHost, item: TreeItem | null | undefined): void {
			const enabled = this.selectEventEnabled;
			this.selectEventEnabled = false;
			this.select(item);
			this.selectEventEnabled = enabled;
		},

		unselect: function (this: TreeListHost, item?: TreeItem): void {
			const data = treeData(this);
			let selections: TreeItem[] = [];
			if (item === undefined) {
				selections = data.selections;
			}
			if ((data.selections as (TreeItem | undefined)[]).includes(item)) {
				selections = [item!];
			}
			if (selections.length !== 0) {
				treeListStatics.textBox.input.blur();
				if (this.unselectEventEnabled) {
					const select: ValueEvent = new Event('unselect') as ValueEvent;
					select.value = selections;
					this.dispatchEvent(select);
				}
				data.selections = [];
				if (this.renderState !== undefined) {
					(this as { syncRenderRows: () => void }).syncRenderRows();
				}
			}
		},

		unselectIn: function (this: TreeListHost, item: TreeItem): void {
			const targets = [];
			for (let target of treeData(this).selections) {
				let node: TreeItem | null | undefined = target;
				while (node) {
					if (node === item) {
						targets.push(target);
						break;
					}
					node = node.parent;
				}
			}
			for (const target of targets) {
				this.unselect(target);
			}
		},

		selectRelative: function (this: TreeListHost, direction: string): void {
			const rows: { item: TreeItem }[] = this.renderState.rows.value;
			const count = rows.length;
			if (count > 0) {
				let index = -1;
				const last = count - 1;
				const selection = this.read();
				if (selection) {
					index = this.rowIndexOf(selection);
				}
				switch (direction) {
					case 'up':
						if (index !== -1) {
							index = Math.max(index - 1, 0);
						} else {
							index = last;
						}
						break;
					case 'down':
						if (index !== -1) {
							index = Math.min(index + 1, last);
						} else {
							index = 0;
						}
						break;
				}
				this.select(rows[index]?.item);
				this.scrollToSelection();
			}
		},

		expandSelection: function (this: TreeListHost): void {
			const item = this.read();
			if (item !== null && item.expanded !== undefined && rowElementOf(item) !== undefined) {
				item.expanded = !item.expanded;
				this.update();
				dispatchChangeEvent(this.element);
			}
		},

		expandToSelection: function (this: TreeListHost, update = true): void {
			const item = this.read();
			if (item !== null) {
				this.expandToItem(item, update);
			}
		},

		expandToItem: function (
			this: TreeListHost,
			item: TreeItem | null | undefined,
			update = true
		): void {
			item = item!.parent!;
			if (!item) return;
			let changed = false;
			while (item.expanded !== undefined) {
				if (!item.expanded) {
					item.expanded = true;
					changed = true;
				}
				item = item.parent!;
			}
			if (changed && update) {
				this.update();
				dispatchChangeEvent(this.element);
			}
		},

		scrollToSelection: function (this: TreeListHost, mode = 'active'): void {
			const selection = this.read();
			if (selection && hasScrollBar(this.element)) {
				const rows: { item: TreeItem }[] = this.renderState.rows.value;
				for (let i = 0; i < rows.length; i++) {
					const item = rows[i]?.item;
					if (item === selection) {
						let scrollTop;
						switch (mode) {
							case 'active':
								scrollTop = clamp(
									this.scrollTop,
									i * ROW_HEIGHT + ROW_HEIGHT - this.innerHeight,
									i * ROW_HEIGHT
								);
								break;
							case 'middle':
								scrollTop =
									Math.round(
										(i * ROW_HEIGHT + 10 - this.innerHeight / 2) / ROW_HEIGHT
									) * ROW_HEIGHT;
								break;
							default:
								return;
						}
						if (this.scrollTop !== scrollTop) {
							this.scrollTop = scrollTop;
							this.syncRenderWindow();
						}
						break;
					}
				}
			}
		},

		scrollToHome: function (this: TreeListHost): void {
			const item = this.rowItemAt(0);
			if (item !== undefined) {
				this.select(item);
			}
			this.scroll(0, 0);
		},

		scrollToEnd: function (this: TreeListHost): void {
			const item = this.rowItemAt(this.rowCount() - 1);
			if (item !== undefined) {
				this.select(item);
			}
			this.scroll(0, this.scrollHeight);
		},

		rowItemAt: function (this: TreeListHost, index: number): TreeItem | undefined {
			return this.renderState.rows.value[index]?.item;
		},

		rowCount: function (this: TreeListHost): number {
			return this.renderState.rows.value.length;
		},

		pageUp: function (this: TreeListHost, select: boolean): void {
			const scrollLines = Math.floor(this.clientHeight / ROW_HEIGHT) - 1;
			if (select) {
				const bottom = this.scrollTop + this.clientHeight;
				const bottomIndex = Math.floor(bottom / ROW_HEIGHT) - 1;
				let index = this.getElementIndexOfSelection(Infinity);
				index = Math.min(index, bottomIndex) - scrollLines;
				index = Math.max(index, 0);
				this.select(this.rowItemAt(index));
			}
			this.scrollTop -= scrollLines * ROW_HEIGHT;
		},

		pageDown: function (this: TreeListHost, select: boolean): void {
			const scrollLines = Math.floor(this.clientHeight / ROW_HEIGHT) - 1;
			if (select) {
				const count = this.rowCount();
				const topIndex = Math.floor(this.scrollTop / ROW_HEIGHT);
				let index = this.getElementIndexOfSelection(0);
				index = Math.max(index, topIndex) + scrollLines;
				index = Math.min(index, count - 1);
				this.select(this.rowItemAt(index));
			}
			this.scrollTop += scrollLines * ROW_HEIGHT;
		},

		getElementIndexOfSelection: function (this: TreeListHost, defIndex: number): number {
			const item = this.read();
			if (!item) return defIndex;
			const index = this.rowIndexOf(item);
			return index === -1 ? defIndex : index;
		},

		rename: function (this: TreeListHost, item: TreeItem): void {
			if (getListConfig(this.element).renamable) {
				const element = rowElementOf(item);
				const { textBox } = treeListStatics;
				if (
					element !== undefined &&
					document.activeElement === this.element &&
					!textBox.parentNode &&
					element.parentNode
				) {
					const nodes = [];
					const { folderMark, nodeIcon } = elementDataOf<NodeElement>(element);
					for (const node of element.childNodes) {
						if (
							node instanceof HTMLElement &&
							node !== folderMark &&
							node !== nodeIcon &&
							addClass(node, 'hidden')
						) {
							nodes.push(node);
						}
					}
					elementDataOf<{ lastText: string }>(textBox).lastText = rowData(element)
						.textNode!.nodeValue as string;
					rowData(element).textNode!.nodeValue = '';
					element.appendChild(textBox);
					elementDataOf<{ hiddenNodes: HTMLElement[] | null }>(textBox).hiddenNodes =
						nodes;
					textBox.write(item.name);
					textBox.getFocus('all');
					textBox.fitContent();
				}
			}
		},

		cancelRenaming: function (this: TreeListHost): void {
			const timer = treeData(this).timer;
			if (timer.target) {
				timer.target = null;
			}
			if (timer.running) {
				timer.running = false;
				timer.remove();
			}
		},

		clear: function (this: TreeListHost): TreeListHost {
			if (this.display === 'search') {
				this.display = 'normal';
				treeData(this).keyword = null;
				this.searchResults = [];
			}
			this.unselect();
			this.syncRenderRows([]);
			return this;
		},

		on: function (
			this: TreeListHost,
			type: string,
			listener: (event: Event) => void,
			options?: boolean | AddEventListenerOptions
		): void {
			this.addEventListener(type, listener, options);
			switch (type) {
				case 'select':
					this.selectEventEnabled = true;
					break;
				case 'unselect':
					this.unselectEventEnabled = true;
					break;
				case 'record':
					this.recordEventEnabled = true;
					break;
				case 'popup':
					this.popupEventEnabled = true;
					break;
				case 'open':
					this.openEventEnabled = true;
					break;
				case 'update':
					this.updateEventEnabled = true;
					break;
			}
		},

		keydown: function (
			this: TreeListHost,
			event: KeyboardEvent & { cmdOrCtrlKey: boolean }
		): void {
			if (!this.data) {
				return;
			}
			if (event.cmdOrCtrlKey) {
				switch (event.code) {
					case 'ArrowUp':
						this.scrollTop -= ROW_HEIGHT;
						break;
					case 'ArrowDown':
						this.scrollTop += ROW_HEIGHT;
						break;
					default:
						return;
				}
				event.stopImmediatePropagation();
			} else if (event.altKey) {
				return;
			} else {
				switch (event.code) {
					case 'Enter':
					case 'NumpadEnter': {
						const item = this.read();
						if (item) {
							event.preventDefault();
							event.stopPropagation();
							this.open(item);
						}
						break;
					}
					case 'Space':
						event.preventDefault();
						return;
					case 'ArrowRight':
						event.preventDefault();
						this.expandSelection();
						break;
					case 'ArrowUp':
						event.preventDefault();
						this.selectRelative('up');
						break;
					case 'ArrowDown':
						event.preventDefault();
						this.selectRelative('down');
						break;
					case 'PageUp':
						event.preventDefault();
						this.pageUp(true);
						break;
					case 'PageDown':
						event.preventDefault();
						this.pageDown(true);
						break;
					case 'F2': {
						const item = this.read();
						if (item) {
							this.cancelRenaming();
							this.rename(item);
						}
						break;
					}
					default:
						return;
				}
				event.stopImmediatePropagation();
			}
		},

		pointerdown: function (this: TreeListHost, event: PointerEvent): void {
			this.dragend();
			this.cancelRenaming();
			switch (event.button) {
				case 0: {
					const target = event.target as NodeElement;
					if (hasClass(target, 'folder-mark')) {
						event.preventDefault();
						const { item } = rowData(target.parentNode);
						item!.expanded = !item!.expanded;
						this.update();
						dispatchChangeEvent(this.element);
					} else {
						const element = rowTargetOf(event.target);
						if (element !== null) {
							const item = rowData(element).item;
							if (item !== undefined && this.read() !== item) {
								this.select(item);
							} else if (
								getListConfig(this.element).renamable &&
								this.getMenuState() === 'closed' &&
								document.activeElement === this.element &&
								event.clientX > (rect(rowData(element).nodeIcon)?.right ?? 0)
							) {
								treeData(this).timer.target = event.target;
							}
						}
					}
					break;
				}
				case 2: {
					const element = seek(event.target, '.node-item');
					const item = rowData(element).item;
					if (
						hasClass(element, 'node-item') &&
						item !== undefined &&
						this.read() !== item
					) {
						this.select(item);
					}
					break;
				}
			}
		},

		pointerup: function (this: TreeListHost, event: PointerEvent): void {
			if (treeData(this).dragging || !this.data) {
				return;
			}
			switch (event.button) {
				case 0:
					if (document.activeElement === this.element) {
						const timer = treeData(this).timer;
						if (timer.target === event.target) {
							timer.running = true;
							timer.elapsed = 0;
							timer.add();
						}
					}
					break;
				case 2:
					if (this.popupEventEnabled && document.activeElement === this.element) {
						const element = seek(event.target, '.node-item');
						const item = rowData(element).item;
						const isSelected = item !== undefined && this.read() === item;
						const popup: PopupEvent = new Event('popup') as PopupEvent;
						popup.value = hasClass(element, 'node-item') && isSelected ? item : null;
						popup.clientX = event.clientX;
						popup.clientY = event.clientY;
						this.dispatchEvent(popup);
					}
					break;
			}
		},

		doubleclick: function (this: TreeListHost, event: MouseEvent): void {
			const element = rowTargetOf(event.target);
			if (element !== null) {
				this.cancelRenaming();
				const item = rowData(element).item!;
				if (item.class === 'folder') {
					item.expanded = !item.expanded;
					this.update();
					dispatchChangeEvent(this.element);
				} else {
					this.open(item);
				}
			}
		},

		dragstart: function (this: TreeListHost, event: TreeListDragEvent): void {
			const row = seek(event.target, '.node-item');
			const dragged = row ? rowData(row).item : this.read();
			if (dragged !== undefined && dragged !== null) {
				try {
					getListConfig(this.element).onDragStart?.(event, dragged);
				} catch {
					void 0;
				}
			}
			if (
				getListConfig(this.element).removable &&
				!treeData(this).dragging &&
				this.display === 'normal' &&
				this.read() !== null &&
				!treeListStatics.textBox.parentNode &&
				(getListConfig(this.element).lockDirectory === false ||
					this.read()!.class !== 'folder')
			) {
				treeData(this).dragging = event;
				Object.defineProperty(event, 'offsetY', { writable: true });
				event.preventDefault = () => {};
				hideDragImage(event.dataTransfer);
				event.hint = createDragAndDropHintElement();
				addClass(event.hint.root, 'for-list');
				this.element.parentNode!.insertBefore(hide(event.hint.root), this.element);
				addClass(this.element, 'dragging');
				const listeners = this.dragListeners;
				this.addEventListener('dragenter', listeners.dragenter);
				this.addEventListener('dragleave', listeners.dragleave);
				this.addEventListener('dragover', listeners.dragover);
				this.addEventListener('drop', listeners.drop);
			}
		},

		dragend: function (this: TreeListHost, _event?: DragEvent): void {
			const data = treeData(this);
			if (data.dragging) {
				removeClass(this.element, 'dragging');
				this.element.parentNode!.removeChild(data.dragging.hint!.root);
				data.dragging = null;
				this.syncRenderRows();
				const listeners = this.dragListeners;
				this.removeEventListener('dragenter', listeners.dragenter);
				this.removeEventListener('dragleave', listeners.dragleave);
				this.removeEventListener('dragover', listeners.dragover);
				this.removeEventListener('drop', listeners.drop);
			}
		},

		dragenter: function (this: TreeListHost, event: DragEvent): void {
			if (treeData(this).dragging) {
				event.preventDefault();
				event.dataTransfer!.dropEffect = 'move';
			}
		},

		dragleave: function (this: TreeListHost, event: DragEvent): void {
			const data = treeData(this);
			if (
				data.dragging &&
				!this.contains(event.relatedTarget as Node) &&
				data.dragging.hint
			) {
				data.dragging.offsetY = -1;
				hide(data.dragging.hint.root);
			}
		},

		dragover: function (this: TreeListHost, event: TreeListDragEvent): void {
			const { dragging } = treeData(this);
			if (dragging) {
				event.preventDefault();
				event.dataTransfer!.dropEffect = 'move';
				if (dragging.offsetY === event.offsetY) {
					return;
				}
				dragging.offsetY = event.offsetY;
				const element = seek(event.target, '.node-item');
				const hint = show(dragging.hint!.root);
				const hintApi = dragging.hint!.api;
				const hintState = hintData(hint);
				if (hasClass(element, 'node-item')) {
					const sItem = rowData(dragging.target).item;
					const dItem = rowData(element).item!;
					if (this.contain(sItem, dItem)) {
						{
							hide(hint);
							return;
						}
					}

					const offsetY = event.offsetY!;
					const position = dItem!.children
						? offsetY < 4
							? 'before'
							: offsetY < 16
								? 'into'
								: 'after'
						: offsetY < 10
							? 'before'
							: 'after';
					switch (position) {
						case 'into':
							if (hintState.target !== element || hintApi.position !== position) {
								const r = hintApi.measure(element);
								hintState.target = element;
								hintApi.position = position;
								hintApi.moveDown().set(r);
								this.syncRenderRows();
							}
							break;
						case 'before':
							if (hintState.target !== element || hintApi.position !== position) {
								const r = hintApi.measure(element);
								r.top -= 1;
								r.height = 2;
								hintState.target = element;
								hintApi.position = position;
								hintApi.moveUp().set(r);
								this.syncRenderRows();
							}
							break;
						case 'after':
							if (hintState.target !== element || hintApi.position !== position) {
								const r = hintApi.measure(element);
								r.top += r.height - 1;
								r.height = 2;
								hintState.target = element;
								hintApi.position = position;
								hintApi.moveUp().set(r);
								this.syncRenderRows();
							}
							break;
					}
				} else {
					const state = renderStateOf(this) as TreeRenderState;
					const rows = state.rows.value;
					const lastRow = rows[rows.length - 1];
					const element =
						lastRow === undefined ? undefined : state.rowElements.get(lastRow.key);
					if (
						element !== undefined &&
						(hintState.target !== element || hintApi.position !== 'append')
					) {
						const r = hintApi.measure(element);
						r.top += r.height - 1;
						r.height = 2;
						hintState.target = element;
						hintApi.position = 'append';
						hintApi.moveUp().set(r);
						this.syncRenderRows();
					}
				}
			}
		},

		drop: function (this: TreeListHost, event: DragEvent): void {
			const { dragging } = treeData(this);
			if (!dragging) {
				return;
			}
			event.stopPropagation();
			const hint = dragging.hint!.root;
			const hintApi = dragging.hint!.api;
			const hintState = hintData(hint);
			if (!hasClass(hint, 'hidden')) {
				const sItem = rowData(dragging.target).item!;
				const dItem = rowData(hintState.target).item!;
				if (hintApi.position !== 'append' && this.contain(sItem, dItem)) {
					return;
				}
				switch (hintApi.position) {
					case 'into':
						this.removeItemTo(sItem, dItem);
						break;
					case 'before':
						this.removeItemToInsert(sItem, dItem);
						break;
					case 'after':
					case 'append': {
						const state = renderStateOf(this) as TreeRenderState;
						const rows = state.rows.value;
						const index = rows.findIndex(
							(row) => state.rowElements.get(row.key) === hintState.target
						);
						const next = rows[index + 1]?.item;
						if (next) {
							this.removeItemToInsert(sItem, next);
						} else {
							this.removeItemTo(sItem, this.root);
						}
						break;
					}
				}
			}

			this.dragend();
		},

		dataChange: function (this: TreeListHost, _event: Event): void {
			if (this.display === 'search') {
				this.searchNodes(treeData(this).keyword!);
			}
		}
	};

/** 元素 → 句柄：窗口模块手里的常是元素（骨架表按 id），按元素反查走这一个入口。 */
const treeListHandles = new WeakMap<Element, TreeListHost>();

export const treeListHandleOf = (element: unknown): TreeListHost | null =>
	element instanceof Element ? (treeListHandles.get(element) ?? null) : null;

/**
 * 句柄原型：`treeListPrototype` 的方法 + 转发到 `element` 的 DOM 面。
 *
 * 方法体沿用元素写法（`this.scrollTop` / `this.addEventListener` / `this.contains`），所以转发面必须
 * 完整——少一个成员，运行期就是 undefined（tsc 会在方法体里抓到，测试会在行为上抓到）。
 */
const listHandleProto: object = (() => {
	const proto: Record<string, unknown> = {};
	Object.assign(proto, treeListPrototype);
	Object.defineProperties(proto, {
		scrollTop: {
			get(this: TreeListHost): number {
				return this.element.scrollTop;
			},
			set(this: TreeListHost, value: number): void {
				this.element.scrollTop = value;
			}
		},
		clientHeight: {
			get(this: TreeListHost): number {
				return this.element.clientHeight;
			}
		},
		scrollHeight: {
			get(this: TreeListHost): number {
				return this.element.scrollHeight;
			}
		},
		innerHeight: {
			get(this: TreeListHost): number {
				return this.element.clientHeight;
			}
		},
		textContent: {
			get(this: TreeListHost): string | null {
				return this.element.textContent;
			},
			set(this: TreeListHost, value: string | null): void {
				this.element.textContent = value;
			}
		},
		parentNode: {
			get(this: TreeListHost): ParentNode | null {
				return this.element.parentNode;
			}
		},
		tabIndex: {
			get(this: TreeListHost): number {
				return this.element.tabIndex;
			},
			set(this: TreeListHost, value: number): void {
				this.element.tabIndex = value;
			}
		}
	});
	Object.assign(proto, {
		contains(this: TreeListHost, node: Node | null): boolean {
			return this.element.contains(node);
		},
		addEventListener(
			this: TreeListHost,
			type: string,
			listener: EventListenerOrEventListenerObject,
			options?: boolean | AddEventListenerOptions
		): void {
			this.element.addEventListener(type, listener, options);
		},
		removeEventListener(
			this: TreeListHost,
			type: string,
			listener: EventListenerOrEventListenerObject,
			options?: boolean | EventListenerOptions
		): void {
			this.element.removeEventListener(type, listener, options);
		},
		dispatchEvent(this: TreeListHost, event: Event): boolean {
			return this.element.dispatchEvent(event);
		},
		focus(this: TreeListHost): void {
			this.element.focus();
		},
		hasAttribute(this: TreeListHost, name: string): boolean {
			return this.element.hasAttribute(name);
		},
		getAttribute(this: TreeListHost, name: string): string | null {
			return this.element.getAttribute(name);
		},
		setAttribute(this: TreeListHost, name: string, value: string): void {
			this.element.setAttribute(name, value);
		}
	});
	return proto;
})();

export function createTreeListHandle(
	element: HTMLElement,
	options?: TreeListApiOptions
): TreeListHost {
	const handle = Object.create(listHandleProto) as TreeListHost;
	(handle as { element: HTMLElement }).element = element;
	const getMenuState = options?.getMenuState ?? (() => 'closed');
	handle.getMenuState = getMenuState;
	handle.renderNodeExtras = options?.renderNodeExtras;
	handle.renderNodeIcon = options?.renderNodeIcon;
	handle.renderState = createTreeRenderState(handle);

	elementDataOf<{ _initialized?: boolean }>(element)._initialized = false;
	handle.display = 'normal';
	treeData(element).keyword = null;
	handle.searchResults = [];
	const listConfig = getListConfig(element);
	listConfig.creators = [];
	listConfig.updaters = [];
	/** 元素已从文档移除（窗口卸载 / HMR 替换）后，Vue 的容器已失效：不再推更新，避免 insertBefore(null)。 */
	const detachedAfterMount = (host: TreeListHost): boolean => {
		const element = host.element;
		const data = treeData(host);
		if (element?.isConnected) {
			data.everConnected = true;
			return false;
		}
		return data.everConnected === true;
	};
	handle.syncRenderRows = function (this: TreeListHost, overrideRows?: unknown): void {
		if (detachedAfterMount(this)) return;
		const state = renderStateOf(this) as TreeRenderState;
		this.initialize();
		const listOwnerData = treeData(this);
		const draggingHint = listOwnerData.dragging?.hint;
		const hintItem =
			draggingHint?.api.position === 'into'
				? (rowDataOrUndefined(hintData(draggingHint.root).target)?.item ?? null)
				: null;
		const rows =
			overrideRows !== undefined
				? (overrideRows as ReturnType<typeof flattenRows>)
				: flattenRows(state, {
						display: this.display,
						data: this.data ?? null,
						searchResults: this.searchResults ?? [],
						foldable: getListConfig(this.element).foldable === true,
						parseName: (item: TreeItem) => this.parseName(item),
						selections: listOwnerData.selections ?? [],
						hintItem,
						root: (this.root ?? null) as TreeItem | null
					});
		state.rows.value = rows;
		state.bump();
		this.syncRenderWindow();
	};
	handle.syncRenderWindow = function (this: TreeListHost): void {
		if (detachedAfterMount(this)) return;
		const state = renderStateOf(this) as TreeRenderState;
		const rows = state.rows.value;
		const { start, end } = computeWindow(
			this.scrollTop ?? 0,
			this.clientHeight ?? 0,
			rows.length
		);
		state.start.value = start;
		state.end.value = end;
	};
	handle.rowIndexOf = function (this: TreeListHost, item: TreeItem): number {
		const state = renderStateOf(this) as TreeRenderState;
		const rows = state.rows.value;
		for (let i = 0; i < rows.length; i++) {
			if (rows[i].item === item) return i;
		}
		return -1;
	};
	handle.setItemClass = function (
		this: TreeListHost,
		item: TreeItem,
		className: string,
		on = true
	): void {
		const state = renderStateOf(this) as TreeRenderState;
		setItemClass(state, item, className, on);
	};
	handle.rowHeight = ROW_HEIGHT;
	handle.bindRow = function (this: TreeListHost, item: TreeItem, el: unknown): void {
		const state = renderStateOf(this);
		if (state === undefined) return;
		const firstBind = el instanceof HTMLElement && rowElementOf(item) !== el;
		bindRowElement(state, item, el);
		if (firstBind) {
			for (const creator of getListConfig(this.element).creators) creator(item);
		}
	};
	handle.bindNodeIcon = function (this: TreeListHost, item: TreeItem, el: HTMLElement): void {
		const row = rowElementOf(item);
		if (row !== undefined) rowData(row).nodeIcon = el;
	};
	handle.bindNodeExtras = function (this: TreeListHost, item: TreeItem, el: HTMLElement): void {
		const row = rowElementOf(item);
		if (row !== undefined) row.extras = el;
	};
	handle.applyRowUpdaters = function (this: TreeListHost): void {
		const state = renderStateOf(this);
		if (state === undefined) return;
		const updaters = getListConfig(this.element).updaters as ((item: TreeItem) => void)[];
		for (const el of state.rowElements.values()) {
			const elData = rowData(el);
			const item = elData.item;
			if (item === undefined) continue;
			if (typeof this.renderNodeIcon === 'function') {
				if (elData.nodeIcon) this.renderNodeIcon(item, elData.nodeIcon);
			} else if (
				elData.nodeIcon === undefined ||
				elData.nodeIcon === null ||
				elData.nodeIcon.classList?.contains('tree-node-icon-placeholder')
			) {
				const created = this.createIcon(item);
				if (elData.nodeIcon != null && elData.nodeIcon.parentNode === el) {
					elData.nodeIcon.replaceWith(created);
				} else {
					el.appendChild(created);
				}
				elData.nodeIcon = created;
			}
			for (const updater of updaters) updater(item);
			if (typeof this.renderNodeExtras === 'function' && el.extras) {
				this.renderNodeExtras(item, el.extras);
			}
			if (typeof this.updateNodeElement === 'function') {
				this.updateNodeElement(el);
			}
		}
	};
	handle.root = Object.defineProperty({}, 'children', {
		get: () => handle.data
	}) as TreeItem;
	treeData(element).timer = new Timer({
		duration: 500,
		callback: (timer: Timer) => {
			const item = handle.read();
			if (item instanceof Object) {
				const target = timer.target;
				const row = rowElementOf(item);
				if (row !== undefined && row.contains(target as Node | null)) {
					handle.rename(item);
				}
			}
			timer.target = null;
			timer.running = false;
		}
	});
	treeData(element).selections = [];
	treeData(element).dragging = null;
	listConfig.padded = element.hasAttribute('padded');
	listConfig.removable = false;
	listConfig.renamable = false;
	listConfig.foldable = true;
	listConfig.lockDirectory = false;
	listConfig.multipleSelect = false;
	handle.selectEventEnabled = false;
	handle.unselectEventEnabled = false;
	handle.recordEventEnabled = false;
	handle.popupEventEnabled = false;
	handle.openEventEnabled = false;
	handle.updateEventEnabled = false;
	element.tabIndex = 0;

	handle.dragListeners = {
		dragenter: (event) => handle.dragenter(event),
		dragleave: (event) => handle.dragleave(event),
		dragover: (event) => handle.dragover(event),
		drop: (event) => handle.drop(event)
	};

	element.addEventListener('scroll', () => handle.resize());
	element.addEventListener('keydown', (event) => handle.keydown(event));
	element.addEventListener('pointerdown', (event) => handle.pointerdown(event));
	element.addEventListener('pointerup', (event) => handle.pointerup(event));
	attachDoubleclick(element, (event) => handle.doubleclick(event));
	element.addEventListener('dragstart', (event) => handle.dragstart(event as TreeListDragEvent));
	element.addEventListener('dragend', (event) => handle.dragend(event));
	element.addEventListener('change', (event) => handle.dataChange(event));

	treeListHandles.set(element, handle);
	return handle;
}

/** 造一棵树列表：返回 `{ root, api }`，元素只作 DOM，句柄在 `api` 上。 */
export function createTreeListElement(options?: TreeListApiOptions): ControlPair<TreeListHost> {
	const element = document.createElement('div');
	element.classList.add('tree-list');
	return { root: element, api: createTreeListHandle(element, options) };
}
