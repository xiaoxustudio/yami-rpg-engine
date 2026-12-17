import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { elementDataOf, elementDataValueOf } from '../../../utils/element-data';
import {
	clamp,
	addClass,
	removeClass,
	hasClass,
	rect,
	hasScrollBar,
	getWindowFramesLength
} from '../../../utils/dom';
import {
	commonListClearElements,
	commonListUpdateHeadAndFoot,
	commonListResize,
	ROW_HEIGHT
} from '../../../utils/common-list';
export interface SelectItem {
	value: unknown;
	name: string;
	tip?: string;
}

export type SelectTarget = HTMLElement & {
	dataItems: SelectItem[];
	dataValue: unknown;
	input(...args: unknown[]): void;
};

export interface SelectListApiOptions {
	setTooltip?: (el: HTMLElement, tip: string) => void;
}

type SelectItemElement = HTMLElement & {
	dataValue?: unknown;
};

interface SelectListElementData {
	target: SelectTarget | null;
	selection: HTMLElement | null;
}
const listData = (el: unknown): SelectListElementData => elementDataOf<SelectListElementData>(el);

/** 宿主 select-box 元素（`SelectTarget`）自身的元素数据 */
const targetData = (el: unknown): { dataItems: SelectItem[]; dataValue: unknown } =>
	elementDataOf<{ dataItems: SelectItem[]; dataValue: unknown }>(el);

/** 列表项元素（`SelectItemElement`）自身的元素数据 */
const itemData = (el: unknown): SelectItemElement => elementDataOf<SelectItemElement>(el);

/**
 * `?.` 兼容视图——`box.selection` 允许为 null，直接交给 `elementDataOf` 会抛 WeakMap key 错
 * （原写法 `box.selection?.dataValue` 在 null 时短路成 undefined）。
 */
const itemDataOrUndefined = (el: unknown): SelectItemElement | undefined =>
	el == null ? undefined : itemData(el);

/**
 * 把选中值提交回宿主（select-box）。
 *
 * 工厂件的 `input`/`loadItems` 在旁表里；组件实例是 api 对象本身，测试夹具按元素经旁表取。
 */
const commitTargetInput = (target: SelectTarget | null, value: unknown): void => {
	if (target === null || target === undefined) return;
	const mapped = getElementApi<{ input?: (value: unknown) => void }>(target);
	// 以方法形式调用，避免「解绑 this」的告警与真实语义偏差
	if (typeof mapped?.input === 'function') {
		mapped.input(value);
		return;
	}
	if (typeof target.input === 'function') target.input(value);
};

export type SelectListApi = {
	state: 'open' | 'closed';
	target: SelectTarget | null;
	elements: HTMLElement[] & {
		versionId: number;
		count: number;
		start: number;
		end: number;
		head: HTMLElement | null;
		foot: HTMLElement | null;
	};
	selection: HTMLElement | null;
	innerHeight: number;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	select(...args: unknown[]): void;
	unselect(...args: unknown[]): void;
	reselect(...args: unknown[]): void;
	open(...args: unknown[]): void;
	close(...args: unknown[]): void;
	resize(...args: unknown[]): void;
	updateHeadAndFoot(): void;
	updateOnResize(): void;
	createItems(items: SelectItem[]): void;
	pageUp(select: boolean): void;
	pageDown(select: boolean): void;
	getElementIndexOfSelection(defIndex: number): number;
	scrollToSelection(): void;
	clearElements(start: number): void;
	clear(...args: unknown[]): HTMLElement;
	pointermove(event: PointerEvent): void;
	windowKeydown(event: KeyboardEvent): void;
	windowPointerdown(event: PointerEvent): void;
	windowResize(event?: Event): void;
	windowBlur(event: Event): void;
};

export function createSelectListApi(
	el: HTMLElement,
	options?: SelectListApiOptions
): SelectListApi {
	const box = el;
	const api = {} as SelectListApi;
	const view = {
		state: 'closed' as 'open' | 'closed',
		elements: Object.assign([] as HTMLElement[], {
			versionId: 0,
			count: 0,
			start: -1,
			end: -1,
			head: null as HTMLElement | null,
			foot: null as HTMLElement | null
		})
	};
	/** 元素视图：旁表 helper（common-list）按元素读 elements / updateOnResize */
	Object.defineProperties(el, {
		elements: {
			configurable: true,
			get: () => view.elements
		}
	});
	const host = el as HTMLElement & {
		elements: SelectListApi['elements'];
		updateOnResize(element: HTMLElement): void;
	};
	const data = listData(box);
	const setTooltip =
		options?.setTooltip ??
		((targetEl: HTMLElement, tip: string): void => {
			targetEl.title = tip;
		});

	data.target = null;
	data.selection = null;

	const read = (): unknown => itemDataOrUndefined(data.selection)?.dataValue;

	const write = (value: unknown): void => {
		const elements = view.elements;
		const count = elements.count;
		if (count !== 0) {
			let target = elements[0];
			for (let i = 0; i < count; i++) {
				if (itemData(elements[i]).dataValue === value) {
					target = elements[i];
					break;
				}
			}
			select(target);
		}
	};

	const select = (element: HTMLElement): void => {
		if (element instanceof HTMLElement && data.selection !== element) {
			unselect();
			data.selection = element;
			addClass(element, 'selected');
		}
	};

	const unselect = (): void => {
		if (data.selection) {
			removeClass(data.selection, 'selected');
			data.selection = null;
		}
	};

	const reselect = (offset: number): void => {
		const elements = view.elements;
		const selection = data.selection!;
		const index = elements.indexOf(selection) + offset;
		if (index >= 0 && index < elements.count) {
			select(elements[index]);
		}
	};

	const open = (target: SelectTarget): void => {
		close();
		view.state = 'open';

		data.target = target;

		createItems(targetData(target).dataItems);

		windowResize();

		document.body.appendChild(box);

		resize();

		write(elementDataValueOf(target));
		scrollToSelection();

		box.addEventListener('pointermove', pointermove);
		box.addEventListener('scroll', resize);
		window.addEventListener('keydown', windowKeydown, { capture: true });
		window.addEventListener('pointerdown', windowPointerdown, { capture: true });
		window.addEventListener('resize', windowResize);
		window.addEventListener('blur', windowBlur);
	};

	const close = (): void => {
		if (view.state === 'closed') {
			return;
		}

		view.state = 'closed';
		data.target = null;
		clear();
		document.body.removeChild(box);

		box.removeEventListener('pointermove', pointermove);
		box.removeEventListener('scroll', resize);
		window.removeEventListener('keydown', windowKeydown, { capture: true });
		window.removeEventListener('pointerdown', windowPointerdown, { capture: true });
		window.removeEventListener('resize', windowResize);
		window.removeEventListener('blur', windowBlur);
	};

	const resize = (): void => {
		commonListResize(host);
	};

	const updateHeadAndFoot = (): void => {
		commonListUpdateHeadAndFoot(host);
	};

	const updateOnResize = (): void => {};

	const createItems = (items: SelectItem[]): void => {
		const { elements } = view;
		elements.start = -1;
		elements.count = 0;

		for (const item of items) {
			const li = document.createElement('div');
			addClass(li, 'select-item');
			itemData(li).dataValue = item.value as SelectItemElement['dataValue'];
			li.textContent = item.name;
			if (item.tip) {
				setTooltip(li, item.tip);
			}
			elements[elements.count++] = li;
		}

		commonListClearElements(host, elements.count);
	};

	const pageUp = (selectFlag: boolean): void => {
		const scrollLines = Math.floor(box.clientHeight / ROW_HEIGHT) - 1;
		if (selectFlag) {
			const bottom = box.scrollTop + box.clientHeight;
			const bottomIndex = Math.floor(bottom / ROW_HEIGHT) - 1;
			let index = getElementIndexOfSelection(Infinity);
			index = Math.min(index, bottomIndex) - scrollLines;
			index = Math.max(index, 0);
			select(view.elements[index]);
		}
		box.scrollBy(0, -scrollLines * ROW_HEIGHT);
	};

	const pageDown = (selectFlag: boolean): void => {
		const scrollLines = Math.floor(box.clientHeight / ROW_HEIGHT) - 1;
		if (selectFlag) {
			const count = view.elements.count;
			const topIndex = Math.floor(box.scrollTop / ROW_HEIGHT);
			let index = getElementIndexOfSelection(0);
			index = Math.max(index, topIndex) + scrollLines;
			index = Math.min(index, count - 1);
			select(view.elements[index]);
		}
		box.scrollBy(0, +scrollLines * ROW_HEIGHT);
	};

	const getElementIndexOfSelection = (defIndex: number): number => {
		const selection = data.selection;
		if (selection instanceof HTMLElement) {
			return view.elements.indexOf(selection);
		}
		return defIndex;
	};

	const scrollToSelection = (): void => {
		if (hasScrollBar(box)) {
			const elements = view.elements;
			const selection = data.selection!;
			const index = elements.indexOf(selection);
			if (index !== -1) {
				const storedHeight = (el as HTMLElement & { innerHeight?: number }).innerHeight;
				const viewHeight =
					typeof storedHeight === 'number' && storedHeight > 0
						? storedHeight
						: box.clientHeight;
				const scrollTop = clamp(
					box.scrollTop,
					index * ROW_HEIGHT + ROW_HEIGHT - viewHeight,
					index * ROW_HEIGHT
				);
				if (box.scrollTop !== scrollTop) {
					box.scrollTop = scrollTop;
				}
			}
		}
	};

	const clearElements = (start: number): void => {
		commonListClearElements(host, start);
	};

	const clear = (): HTMLElement => {
		unselect();
		box.textContent = '';
		commonListClearElements(host, 0);
		view.elements.count = 0;
		view.elements.start = -1;
		view.elements.end = -1;
		updateHeadAndFoot();
		return box;
	};

	const pointermove = (event: PointerEvent): void => {
		const element = (event.target as HTMLElement).closest('.select-item') as HTMLElement | null;
		if (element && !hasClass(element, 'selected')) {
			write(itemData(element).dataValue);
		}
	};

	const windowKeydown = (event: KeyboardEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		switch (event.code) {
			case 'Escape':
				close();
				break;
			case 'Enter':
			case 'NumpadEnter': {
				const value = read();
				if (value !== undefined) {
					commitTargetInput(data.target, value);
				}
				close();
				break;
			}
			case 'ArrowUp':
				reselect(-1);
				scrollToSelection();
				break;
			case 'ArrowDown':
				reselect(1);
				scrollToSelection();
				break;
			case 'Home': {
				const elements = view.elements;
				box.scroll(0, 0);
				select(elements[0]);
				break;
			}
			case 'End': {
				const elements = view.elements;
				const last = elements.count - 1;
				box.scroll(0, box.scrollHeight);
				select(elements[last]);
				break;
			}
			case 'PageUp':
				pageUp(true);
				break;
			case 'PageDown':
				pageDown(true);
				break;
		}
	};

	const windowPointerdown = (event: PointerEvent): void => {
		switch (event.button) {
			case 0: {
				const target = data.target!;
				const eventTarget = event.target as HTMLElement;
				if (eventTarget === box) {
					event.preventDefault();
					return;
				}
				if (eventTarget.closest('.select-box') === target) {
					event.stopImmediatePropagation();
					close();
					return;
				}
				const item = eventTarget.closest('.select-item') as HTMLElement | null;
				if (item && item.parentNode === box) {
					event.preventDefault();
					if (event.altKey) {
						return;
					}
					commitTargetInput(target, itemData(item).dataValue);
				}
				close();
				return;
			}
			case 2:
				close();
				return;
		}
	};

	const windowResize = (_event?: Event): void => {
		const MAX_LINES = 30;
		const r = rect(data.target!);
		const rl = r.left;
		const rt = r.top;
		const rb = r.bottom;
		const rw = r.width;
		const count = view.elements.count;
		const space = window.innerHeight - rb;
		const below = space >= Math.min(count, 10) * ROW_HEIGHT;
		const capacity = below ? Math.floor(space / ROW_HEIGHT) : Math.floor(rt / ROW_HEIGHT);
		const lines = Math.min(count, capacity, MAX_LINES);
		const top = below ? rb : rt - lines * ROW_HEIGHT;
		box.style.left = `${rl}px`;
		box.style.top = `${top}px`;
		box.style.width = `calc(${rw}px - var(--2dpx))`;
		box.style.height = `${lines * ROW_HEIGHT}px`;
		box.style.zIndex = `${getWindowFramesLength()}`;
	};

	const windowBlur = (_event: Event): void => {
		close();
	};

	Object.assign(api, {
		read,
		write,
		select,
		unselect,
		reselect,
		open,
		close,
		resize,
		updateHeadAndFoot,
		updateOnResize,
		createItems,
		pageUp,
		pageDown,
		getElementIndexOfSelection,
		scrollToSelection,
		clearElements,
		clear,
		pointermove,
		windowKeydown,
		windowPointerdown,
		windowResize,
		windowBlur
	});
	Object.defineProperties(api, {
		state: {
			get: () => view.state,
			set: (value: 'open' | 'closed') => {
				view.state = value;
			}
		},
		elements: {
			get: () => view.elements,
			set: (value: SelectListApi['elements']) => {
				view.elements = value;
			}
		},
		target: {
			get: () => data.target,
			set: (value: SelectTarget | null) => {
				data.target = value;
			}
		},
		selection: {
			get: () => data.selection,
			set: (value: HTMLElement | null) => {
				data.selection = value;
			}
		},
		innerHeight: {
			get: () => (el as HTMLElement & { innerHeight?: number }).innerHeight,
			set: (value: number) => {
				(el as HTMLElement & { innerHeight?: number }).innerHeight = value;
			}
		}
	});
	setElementApi(el, api);

	return api;
}

export function createSelectListElement(
	options?: SelectListApiOptions
): ControlPair<SelectListApi> {
	const el = document.createElement('div');
	el.classList.add('select-list');
	return { root: el, api: createSelectListApi(el, options) };
}
