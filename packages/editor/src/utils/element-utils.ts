import { $, renderDetached } from '@app/utils/dom';
import { Timer } from '@app/utils/timer';
import { Cursor } from '../composables/usePointerObjectWindow';
import { YMScrollBar, elementDataOf, elementDataValueOf } from '@open-yami/ui-kit';
import { attachDoubleclick, detachDoubleclick } from '@app/utils/doubleclick';
import { controlApiOfElement } from './control-instance';
import { Fragment, h, render, type VNode } from 'vue';
import type { EditorEvent, YamiMouseEvent, YamiEvent } from '@app/types/editor-event';

export interface ScrollableElement extends HTMLElement {
	beginScrolling(): void;
	endScrolling(): void;
	setScroll(left: number, top: number): void;
	setScrollLeft(left: number): void;
	setScrollTop(top: number): void;
	updateScrollbars(): void;
	scrollPointerup: (event: YamiMouseEvent) => void;
	scrollPointermove: (event: YamiMouseEvent) => void;
	scrollPointerdown?: (event: YamiEvent) => void;
	rawScrollLeft?: number;
	rawScrollTop?: number;
}

/**
 * 组件实例 → 根元素。
 *
 * 契约迁移后控件表里存的是**组件实例**（`defineExpose({ root })`），但 `show` / `hide` /
 * `disable` 这类是 DOM 语义。调用点按约定应当传 `elementOf(...)`；这里再兜一层，是为了让
 * 「漏改一处」退化成可控的 no-op + 一条告警，而不是每次选中都刷一屏 `has no classList`。
 */
export const elementOf = (el: unknown): Element | null => {
	if (el == null) return null;
	if (el instanceof Element) return el;
	const target = el as { root?: unknown; $el?: unknown };
	if (target.root instanceof Element) return target.root;
	if (target.$el instanceof Element) return target.$el;
	return null;
};

export function on(
	// oxlint-disable-next-line no-explicit-any
	el: any,
	type: string,
	// oxlint-disable-next-line no-explicit-any
	listener: (event: any) => void,
	options?: AddEventListenerOptions
): void {
	// 引擎初始化早于懒挂载的页面（`PaletteNode` 用 v-if，未激活的页不挂）：
	// 此时节点确实是 null，属预期；页面激活后由各自的组件挂监听，这里不报错。
	if (!el) return;
	if (typeof el.on === 'function') {
		el.on(type, listener, options);
		return;
	}
	// 元素 API 退场后能力在组件实例上：先按元素反查实例的 on
	const api = controlApiOfElement(el);
	if (typeof api?.on === 'function') {
		(api.on as (t: string, l: (event: unknown) => void, o?: AddEventListenerOptions) => void)(
			type,
			listener,
			options
		);
		return;
	}
	const target = elementOf(el);
	if (!target) return;
	if (type === 'doubleclick') {
		attachDoubleclick(target, listener, options);
		return;
	}
	target.addEventListener(type, listener, options);
}

export function off(
	// oxlint-disable-next-line no-explicit-any
	el: any,
	type: string,
	// oxlint-disable-next-line no-explicit-any
	listener: (event: any) => void,
	options?: EventListenerOptions
): void {
	if (!el) return;
	if (typeof el.off === 'function') {
		el.off(type, listener, options);
		return;
	}
	const target = elementOf(el);
	if (!target) return;
	if (type === 'doubleclick') {
		detachDoubleclick(target, listener, options);
		return;
	}
	target.removeEventListener(type, listener, options);
}

export function emit(el: EventTarget, type: string, detail?: unknown): boolean {
	return el.dispatchEvent(new CustomEvent(type, { detail }));
}

export function show<T>(el: T): T {
	if (el == null) return el;
	removeClass(el, 'hidden');
	return el;
}

export function hide<T>(el: T): T {
	if (el == null) return el;
	addClass(el, 'hidden');
	return el;
}

export function addClass(el: unknown, className: string): boolean {
	const target = elementOf(el);
	if (!target) {
		if (el != null) console.error('[addClass] el has no classList:', el);
		return false;
	}
	if (!target.classList.contains(className)) {
		target.classList.add(className);
		return true;
	}
	return false;
}

export function removeClass(el: unknown, className: string): boolean {
	const target = elementOf(el);
	if (!target) {
		if (el != null) console.error('[removeClass] el has no classList:', el);
		return false;
	}
	if (target.classList.contains(className)) {
		target.classList.remove(className);
		return true;
	}
	return false;
}

export function hasClass(el: unknown, className: string): boolean {
	const target = elementOf(el);
	if (!target) return false;
	return target.classList.contains(className);
}

export function enable(el: unknown): void {
	removeClass(el, 'disabled');
}

export function disable(el: unknown): void {
	addClass(el, 'disabled');
}

export function seek(el: HTMLElement, tagName: string, count: number = 1): HTMLElement {
	let element: HTMLElement = el;
	while (count-- > 0) {
		if (
			element.tagName !== tagName.toUpperCase() &&
			element.parentNode instanceof HTMLElement
		) {
			element = element.parentNode;
			continue;
		}
		break;
	}
	return element;
}

export function css(el: Element): CSSStyleDeclaration {
	return getComputedStyle(el);
}

export function rect(el: unknown): DOMRect {
	return (el as Element).getBoundingClientRect();
}

/** 清空元素内容。 */
export function clear(el: unknown): unknown {
	if (el == null) return el;
	if (el instanceof Node) {
		const element = el as HTMLElement & { clear?: () => unknown };
		if (typeof element.clear === 'function') {
			element.clear();
			return element;
		}
		// 元素 API 退场后，能力在组件实例上：按元素反查实例再调
		const api = controlApiOfElement(el);
		if (typeof api?.clear === 'function') {
			api.clear();
			return element;
		}
		el.textContent = '';
		return element;
	}
	const control = el as { clear?: () => unknown };
	if (typeof control.clear === 'function') {
		control.clear();
		return el;
	}
	const element = elementOf(el);
	if (element instanceof Node) return clear(element);
	return el;
}

// oxlint-disable-next-line no-explicit-any
export function read(el: unknown): any {
	if (el == null) {
		return undefined;
	}
	if (typeof (el as { read: () => unknown }).read === 'function') {
		return (el as { read: () => unknown }).read();
	}
	const api = controlApiOfElement(el);
	if (typeof api?.read === 'function') {
		return api.read();
	}
	return elementDataValueOf(el);
}

export function write(el: unknown, value: unknown): void {
	if (el == null) {
		return;
	}
	if (typeof (el as { write: (value: unknown) => void }).write === 'function') {
		(el as { write: (value: unknown) => void }).write(value);
	} else if (typeof controlApiOfElement(el)?.write === 'function') {
		controlApiOfElement(el)!.write!(value);
	} else if (
		el instanceof HTMLElement &&
		!Object.prototype.hasOwnProperty.call(el, 'dataValue')
	) {
		elementDataOf<{ dataValue?: unknown }>(el).dataValue = value;
	} else {
		(el as { dataValue: unknown }).dataValue = value;
	}
}

export function getFocus(el: unknown, mode: string | null = null): void {
	const target = el as
		| {
				focus?(): void;
				select?(): void;
				value?: string;
				selectionStart?: number;
				selectionEnd?: number;
				scrollLeft?: number;
		  }
		| null
		| undefined;
	setTimeout(() => {
		if (!target) return;
		const api = controlApiOfElement(el);
		if (typeof api?.getFocus === 'function') {
			(api.getFocus as (mode?: string) => void)(mode ?? undefined);
			return;
		}
		const componentTarget = target as { getFocus?: (mode?: string) => void };
		if (typeof componentTarget.getFocus === 'function') {
			componentTarget.getFocus(mode ?? undefined);
			return;
		}
		if (typeof target.focus === 'function') {
			target.focus();
			switch (mode) {
				case 'all':
					if (typeof target.select === 'function') {
						target.select();
						target.scrollLeft = 0;
					}
					break;
				case 'end':
					if (typeof target.selectionStart === 'number') {
						const endIndex = target.value!.length;
						target.selectionStart = endIndex;
						target.selectionEnd = endIndex;
					}
					break;
			}
		}
	});
}

const resizeEvent = new Event('resize');
export function dispatchResizeEvent(el: EventTarget): void {
	el.dispatchEvent(resizeEvent);
}

export function focus(el: HTMLElement): void {
	el.focus();
}

export function blur(el: HTMLElement): void {
	el.blur();
}

export const setTooltip = (function IIFE() {
	const tooltip = $('#tooltip');
	const capture = { capture: true };
	let state: string = 'closed';
	let target: HTMLElement | null = null;
	let timeStamp: number = 0;
	let clientX: number = 0;
	let clientY: number = 0;
	const parseTip = function (tip: string): Array<string | VNode> {
		const nodes: Array<string | VNode> = [];
		const pattern = /<b>([\s\S]*?)<\/b>|<tooltip-line><\/tooltip-line>/g;
		let index = 0;
		let match: RegExpExecArray | null;
		while ((match = pattern.exec(tip)) !== null) {
			if (match.index > index) {
				nodes.push(tip.slice(index, match.index));
			}
			if (match[0].startsWith('<b>')) {
				nodes.push(h('b', {}, match[0].slice(3, -4)));
			} else {
				nodes.push(h('div', { class: 'tooltip-line' }));
			}
			index = pattern.lastIndex;
		}
		if (index < tip.length) {
			nodes.push(tip.slice(index));
		}
		return nodes;
	};
	const createTimer = () =>
		new Timer({
			duration: 0,
			callback: () => {
				if (state === 'waiting') {
					let tip = (target as (HTMLElement & { tip?: string }) | null)?.tip ?? '';
					if (!tip) {
						state = 'closed';
						window.removeEventListener('keydown', close, capture);
						window.removeEventListener('pointerdown', close, capture);
						return;
					}
					const hotkey = target?.getAttribute?.('hotkey');
					if (hotkey) {
						if (tip.includes('\n')) {
							tip = tip.replace('\n', ` (${hotkey})\n`);
						} else {
							tip += ` (${hotkey})`;
						}
					}
					state = 'open';
					addClass(tooltip, 'open');
					render(h(Fragment, parseTip(tip)), tooltip);
					const { width, height } = tooltip.getBoundingClientRect();
					const right = window.innerWidth - width;
					const bottom = window.innerHeight - height;
					const x = Math.min(clientX + 10, right);
					const y = Math.min(clientY + 15, bottom);
					tooltip.style.left = `${x}px`;
					tooltip.style.top = `${y}px`;
				}
			}
		});
	let timer: Timer | null = null;

	const close = function (): void {
		switch (state) {
			case 'waiting':
			case 'open':
				state = 'closed';
				timer?.remove();
				removeClass(tooltip, 'open');
				window.removeEventListener('keydown', close, capture);
				window.removeEventListener('pointerdown', close, capture);
				break;
		}
	};

	const pointermove = function (this: HTMLElement, event: PointerEvent): void {
		if (timeStamp === event.timeStamp) {
			return;
		}
		timeStamp = event.timeStamp;
		switch (state) {
			case 'closed':
				if (target !== this) {
					state = 'waiting';
					// oxlint-disable-next-line no-this-alias
					target = this;
					const t = (timer ??= createTimer());
					t.elapsed = 0;
					t.duration = 250;
					t.add();
					clientX = event.clientX;
					clientY = event.clientY;
					window.addEventListener('keydown', close, capture);
					window.addEventListener('pointerdown', close, capture);
				}
				break;
			case 'waiting':
				if (target === this) {
					const t = (timer ??= createTimer());
					t.elapsed = 0;
					t.add();
					clientX = event.clientX;
					clientY = event.clientY;
				} else {
					close();
				}
				break;
			case 'open':
				if (target !== this) {
					close();
				}
				break;
		}
	};

	const pointerleave = function (this: HTMLElement, event: PointerEvent): void {
		if (
			!(event.relatedTarget instanceof HTMLElement && tooltip.contains(event.relatedTarget))
		) {
			target = null;
			close();
		}
	};

	tooltip.addEventListener('pointerleave', (_event: PointerEvent) => {
		target = null;
		close();
	});

	return function (el: HTMLElement & { tip?: string }, tip: string | (() => string)): void {
		if ('tip' in el === false) {
			el.addEventListener('pointermove', pointermove);
			el.addEventListener('pointerleave', pointerleave);
		}
		switch (typeof tip) {
			case 'string':
				el.tip = tip;
				break;
			case 'function':
				Object.defineProperty(el, 'tip', {
					configurable: true,
					get: tip as () => string
				});
				break;
		}
	};
})();

export function hideChildNodes(el: Node): void {
	for (const childNode of el.childNodes) {
		if (childNode.nodeType === Node.ELEMENT_NODE) {
			hide(childNode as HTMLElement);
		}
	}
}

export function showChildNodes(el: Node): void {
	for (const childNode of el.childNodes) {
		if (childNode.nodeType === Node.ELEMENT_NODE) {
			show(childNode as HTMLElement);
		}
	}
}

const changeEvents = [
	new Event('change', { bubbles: true }),
	new Event('change', { bubbles: true })
];
export function dispatchChangeEvent(el: unknown, index: number = 0): void {
	(el as EventTarget).dispatchEvent(changeEvents[index]);
}

const updateEvent = new Event('update');
export function dispatchUpdateEvent(el: HTMLElement): void {
	el.dispatchEvent(updateEvent);
}

export function hasScrollBar(el: HTMLElement): boolean {
	return el.clientWidth < el.scrollWidth || el.clientHeight < el.scrollHeight;
}

export function isInContent(el: unknown, event: MouseEvent): boolean {
	const target = el as {
		scrollLeft: number;
		scrollTop: number;
		clientWidth: number;
		clientHeight: number;
	};
	const coords = getRelativeCoords(event, target);
	const x = coords.x - target.scrollLeft;
	const y = coords.y - target.scrollTop;
	return x >= 0 && x < target.clientWidth && y >= 0 && y < target.clientHeight;
}

function renderElement(vnode: VNode): HTMLElement {
	return renderDetached(vnode);
}

interface ScrollBarComponentApi {
	bind(target: HTMLElement, type: string): void;
	updateHorizontalBar(): void;
	updateVerticalBar(): void;
	updateDisplay(value: boolean): void;
}

function createScrollBar(): { root: HTMLElement; api: ScrollBarComponentApi | null } {
	const vnode = h(YMScrollBar);
	const root = renderElement(vnode);
	const exposed = (
		vnode as VNode & { component?: { exposed?: ScrollBarComponentApi | null } | null }
	).component?.exposed;
	return { root, api: exposed ?? null };
}

export function addScrollbars(el: HTMLElement): void {
	const host = el as ScrollableElement;
	const hBarPair = createScrollBar();
	const vBarPair = createScrollBar();
	const hBar = hBarPair.root;
	const vBar = vBarPair.root;
	const corner = renderElement(h('div', { class: 'scroll-corner' }));
	const parent = el.parentNode as Node;
	const next = el.nextSibling;
	if (next) {
		parent.insertBefore(hBar, next);
		parent.insertBefore(vBar, next);
		parent.insertBefore(corner, next);
	} else {
		parent.appendChild(hBar);
		parent.appendChild(vBar);
		parent.appendChild(corner);
	}
	// 滚动条是工厂件：能力在 pair.api 上，元素只作 DOM
	const hBarApi = hBarPair.api;
	const vBarApi = vBarPair.api;
	hBarApi?.bind(el, 'horizontal');
	vBarApi?.bind(el, 'vertical');

	const wheel = (event: WheelEvent) => {
		el.dispatchEvent(new WheelEvent('wheel', event));
	};
	on(hBar, 'wheel', wheel as (event: EditorEvent) => void, { passive: true });
	on(vBar, 'wheel', wheel as (event: EditorEvent) => void, { passive: true });
	on(corner, 'wheel', wheel as (event: EditorEvent) => void, { passive: true });

	const userscroll = new Event('userscroll');

	host.beginScrolling = function () {
		addClass(hBar, 'dragging');
		addClass(vBar, 'dragging');
	};

	host.endScrolling = function () {
		removeClass(hBar, 'dragging');
		removeClass(vBar, 'dragging');
	};

	host.setScroll = function (left: number, top: number) {
		const sl = el.scrollLeft;
		const st = el.scrollTop;
		el.scroll(left, top);
		if (el.scrollLeft !== sl || el.scrollTop !== st) {
			el.dispatchEvent(userscroll);
		}
	};

	host.setScrollLeft = function (left: number) {
		const sl = el.scrollLeft;
		el.scrollLeft = left;
		if (el.scrollLeft !== sl) {
			el.dispatchEvent(userscroll);
		}
	};

	host.setScrollTop = function (top: number) {
		const st = el.scrollTop;
		el.scrollTop = top;
		if (el.scrollTop !== st) {
			el.dispatchEvent(userscroll);
		}
	};

	let withCorner = false;
	host.updateScrollbars = function () {
		if (el.clientWidth < el.scrollWidth && el.clientHeight < el.scrollHeight) {
			if (!withCorner) {
				withCorner = true;
				addClass(hBar, 'with-corner');
				addClass(vBar, 'with-corner');
				addClass(corner, 'visible');
			}
		} else {
			if (withCorner) {
				withCorner = false;
				removeClass(hBar, 'with-corner');
				removeClass(vBar, 'with-corner');
				removeClass(corner, 'visible');
			}
		}
		hBarApi?.updateHorizontalBar();
		vBarApi?.updateVerticalBar();
	};
}

export function addSetScrollMethod(el: HTMLElement): void {
	const host = el as ScrollableElement;
	const userscroll = new Event('userscroll');

	host.setScroll = function (left: number, top: number) {
		const sl = el.scrollLeft;
		const st = el.scrollTop;
		el.scroll(left, top);
		if (el.scrollLeft !== sl || el.scrollTop !== st) {
			el.dispatchEvent(userscroll);
		}
	};
}

type ScrollDragEvent = PointerEvent & {
	mode?: string;
	scrollLeft: number;
	scrollTop: number;
};
interface ScrollDragData {
	dragging: ScrollDragEvent | null;
}
const scrollDragData = (el: unknown): ScrollDragData => elementDataOf<ScrollDragData>(el);

const defaultPointerdown = function (this: ScrollableElement, event: YamiMouseEvent) {
	const data = scrollDragData(this);
	if (data.dragging) {
		return;
	}
	switch (event.button) {
		case 0:
			if (event.altKey) {
				event.preventDefault();
				event.stopImmediatePropagation();
				data.dragging = event as ScrollDragEvent;
				event.mode = 'scroll';
				event.scrollLeft = this.scrollLeft;
				event.scrollTop = this.scrollTop;
				Cursor.open('cursor-grab');
				window.addEventListener('pointerup', this.scrollPointerup as EventListener);
				window.addEventListener('pointermove', this.scrollPointermove as EventListener);
			}
			break;
	}
};

const scrollPointerup = function (this: ScrollableElement, event: YamiMouseEvent) {
	const data = scrollDragData(this);
	const { dragging } = data;
	if (dragging && relate(dragging, event)) {
		switch (dragging.mode) {
			case 'scroll':
				Cursor.close('cursor-grab');
				break;
		}
		data.dragging = null;
		window.removeEventListener('pointerup', this.scrollPointerup as EventListener);
		window.removeEventListener('pointermove', this.scrollPointermove as EventListener);
	}
};

const scrollPointermove = function (this: ScrollableElement, event: YamiMouseEvent) {
	const { dragging } = scrollDragData(this);
	if (dragging && relate(dragging, event)) {
		switch (dragging.mode) {
			case 'scroll':
				this.scrollLeft = dragging.scrollLeft + dragging.clientX - event.clientX;
				this.scrollTop = dragging.scrollTop + dragging.clientY - event.clientY;
				break;
		}
	}
};

export function listenDraggingScrollbarEvent(
	el: HTMLElement,
	pointerdown: (event: YamiMouseEvent) => void = defaultPointerdown,
	options?: boolean | AddEventListenerOptions
): void {
	const host = el as ScrollableElement;
	host.scrollPointerup = scrollPointerup.bind(host);
	host.scrollPointermove = scrollPointermove.bind(host);
	on(el, 'pointerdown', pointerdown, options as AddEventListenerOptions);
}

export function getRelativeCoords(event: YamiMouseEvent, el: unknown): { x: number; y: number } {
	const target = el as Element;
	const rect = target.getBoundingClientRect();
	return {
		x: event.clientX - rect.left - target.clientLeft + target.scrollLeft,
		y: event.clientY - rect.top - target.clientTop + target.scrollTop
	};
}

export function hideDragImage(dt: DataTransfer): void {
	dt.setDragImage(renderElement(h('div', { class: 'no-drag-image' })), 0, 0);
}

export function drawAndFitImage(
	ctx: CanvasRenderingContext2D,
	image: CanvasImageSource & { width: number; height: number },
	sx: number = 0,
	sy: number = 0,
	sw: number = image.width,
	sh: number = image.height
): void {
	const width = ctx.canvas.width;
	const height = ctx.canvas.height;
	let dw: number;
	let dh: number;
	if (sw <= width && sh <= height) {
		dw = sw;
		dh = sh;
	} else {
		const scaleX = width / sw;
		const scaleY = height / sh;
		if (scaleX < scaleY) {
			dw = width;
			dh = Math.round(sh * scaleX);
		} else {
			dw = Math.round(sw * scaleY);
			dh = height;
		}
	}
	const dx = (width - dw) >> 1;
	const dy = (height - dh) >> 1;
	ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
}

export function relate(
	a: { type: string; pointerId?: number } | Record<string, unknown>,
	b?: { type: string; pointerId?: number } | Record<string, unknown> | null
): boolean {
	return !!a && a.pointerId === b?.pointerId;
}
