import { render, type VNode } from 'vue';
import { createPayloadEvent, getElementApi } from '@yami/ui-kit';
import type { YamiElement } from '@app/types/element-api';
import { append, remove } from '@app/utils/array';
import { controlApiOfElement } from './control-instance';

/**
 * **唯一的「离屏节点」创建缝隙**。
 *
 * 模块在没有模板宿主的地方需要一次性节点时（列表行里的文本片段、命令行的行号方块……），
 * 统一走这里，避免 `document.createElement` + `render()` 的样板散落各处。
 *
 * 注意：**有模板宿主时仍应优先用模板节点 `cloneNode`**——不要把 Vue 管理的 DOM 当容器
 * 渲染外来 vnode。
 */
export function renderDetached(vnode: VNode): HTMLElement {
	const host = createDetachedElement();
	render(vnode, host);
	const el = host.firstElementChild as HTMLElement;
	el?.remove();
	return el;
}

/** 创建一个**不在文档里**的 `div`（与 `renderDetached` 同属唯一创建缝隙）。 */
export function createDetachedElement(): HTMLDivElement {
	return document.createElement('div');
}

/**
 * 按 id 批量取控件根元素（等价于旧的 `registryElements(xxxEls, ids)`，但不经过注册表）。
 *
 * 用在「页面只要给自己的输入框挂 focus/blur 监听」这类场景：控件就在页面自己的 DOM 里，
 * 不需要为了拿元素而把它们登记进共享注册表。**在 `onMounted` 之后调用**（节点已挂载）。
 */
export function queryElementsByIds(ids: readonly string[]): HTMLElement[] {
	if (ids.length === 0) return [];
	const selector = ids.map((id) => `#${id}`).join(',');
	return Array.from(document.querySelectorAll<HTMLElement>(selector));
}
export function addClass(el: HTMLElement, className: string): boolean {
	if (!el.classList.contains(className)) {
		el.classList.add(className);
		return true;
	}
	return false;
}

export function removeClass(el: HTMLElement, className: string): boolean {
	if (el.classList.contains(className)) {
		el.classList.remove(className);
		return true;
	}
	return false;
}

export function hasClass(el: HTMLElement, className: string): boolean {
	return el.classList.contains(className);
}

export function show(el: HTMLElement): void {
	el.style.display = '';
}

export function hide(el: HTMLElement): void {
	el.style.display = 'none';
}

export function css(el: HTMLElement, property: string): string;
export function css(el: HTMLElement, property: string, value: string): void;
export function css(el: HTMLElement, properties: Record<string, string>): void;
export function css(
	el: HTMLElement,
	...args: [string] | [string, string] | [Record<string, string>]
): string | void {
	if (args.length === 1) {
		return (getComputedStyle(el as Element) as CSSStyleDeclaration & Record<string, string>)[
			args[0] as string
		];
	}
	if (args.length === 2) {
		(el.style as CSSStyleDeclaration & Record<string, string>)[args[0] as string] =
			args[1] as string;
		return;
	}
	if (typeof args[0] === 'object' && args[0] !== null) {
		const props = args[0] as Record<string, string>;
		for (const key in props) {
			(el.style as CSSStyleDeclaration & Record<string, string>)[key] = props[key];
		}
	}
}

export function rect(el: HTMLElement): DOMRect {
	return el.getBoundingClientRect();
}

export function on(
	el: EventTarget,
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void {
	el.addEventListener(type, listener as EventListener, options);
}

export function off(
	el: EventTarget,
	type: string,
	listener: (event: Event) => void,
	options?: boolean | EventListenerOptions
): void {
	el.removeEventListener(type, listener as EventListener, options);
}

export function dispatchResizeEvent(el: HTMLElement): void {
	el.dispatchEvent(new Event('resize', { bubbles: false }));
}

export function dispatchChangeEvent(el: HTMLElement, index?: number): void {
	const event = createPayloadEvent('change', {} as { index: number }, { bubbles: true });
	if (index !== undefined) {
		event.index = index;
	}
	el.dispatchEvent(event);
}

export const measureText = (function IIFE() {
	const size = { width: 0, lines: 0 };
	const container = document.createElement('div');
	container.classList.add('text');
	let appended = false;
	let usedFont = '';
	let lineHeight = 0;
	container.style.whiteSpace = 'pre';
	const cache = new Map<string, { width: number; lines: number }>();
	const MAX_CACHE = 4096;
	const MAX_CACHE_TEXT = 256;
	return function (text: string, font = ''): { width: number; lines: number } {
		const cacheable = text.length <= MAX_CACHE_TEXT;
		const key = font + ' ' + text;
		const cached = cacheable ? cache.get(key) : undefined;
		if (cached) {
			size.width = cached.width;
			size.lines = cached.lines;
			return size;
		}
		if (appended === false) {
			appended = true;
			document.body.appendChild(container);
			container.textContent = 'a';
			lineHeight = container.offsetHeight;
			void Promise.resolve().then(() => {
				appended = false;
				container.textContent = '';
				container.remove();
			});
		}
		if (usedFont !== font) {
			usedFont = font;
			container.style.fontFamily = font ?? '';
		}
		container.textContent = text;
		size.width = container.offsetWidth;
		size.lines = container.offsetHeight / lineHeight;
		if (cacheable) {
			if (cache.size >= MAX_CACHE) cache.clear();
			cache.set(key, { width: size.width, lines: size.lines });
		}
		return size;
	};
})();

export const request = (function IIFE() {
	const callbacks: (() => void)[] = [];
	return function (callback: () => void): void {
		if (append(callbacks, callback)) {
			requestAnimationFrame(() => {
				if (remove(callbacks, callback)) {
					callback();
				}
			});
		}
	};
})();

function $(selector: `#${string}`): YamiElement;
function $(selector: string): NodeListOf<YamiElement>;
function $(selector: string): YamiElement | NodeListOf<YamiElement> {
	const regexp = /^#(\w|-)+$/;
	if (regexp.test(selector)) {
		return document.querySelector(selector) as YamiElement;
	} else {
		return document.querySelectorAll(selector) as NodeListOf<YamiElement>;
	}
}
export { $ };

export const getElementReader = function (prefix: string) {
	// oxlint-disable-next-line no-explicit-any
	return function (suffix: string): any {
		const element = $(`#${prefix}-${suffix}`) as HTMLElement & { read?: () => unknown };
		if (!element) {
			console.warn(`[reader] element not found: #${prefix}-${suffix}`);
			return undefined;
		}
		const api =
			getElementApi<{ read?: () => unknown }>(element) ?? controlApiOfElement(element);
		if (typeof api?.read === 'function') return api.read();
		return typeof element.read === 'function' ? element.read() : undefined;
	};
};

export const getElementWriter = function (prefix: string, bindingObject?: Record<string, unknown>) {
	return function (suffix: string | number, value?: unknown): void {
		if (value === undefined) {
			const nodes = typeof suffix === 'string' ? suffix.split('-') : [suffix];
			value = bindingObject;
			for (const node of nodes) {
				value = (value as Record<string, unknown>)[node];
			}
		}
		const element: YamiElement = $(`#${prefix}-${suffix}`);
		if (!element) {
			console.warn(`[writer] element not found: #${prefix}-${suffix}`);
			return;
		}
		const api =
			getElementApi<{ write?: (value: unknown) => void }>(element) ??
			controlApiOfElement(element);
		if (typeof api?.write === 'function') {
			api.write(value);
		} else if (typeof element.write === 'function') {
			element.write(value);
		} else {
			console.warn(`[writer] element has no write(): #${prefix}-${suffix}`);
		}
	};
};

/**
 * 按 DOM 目标反查**文件行元素**。
 *
 * 行元素由模板渲染、`file` 由回写桥挂上行（见 `YMFileBodyPane.bindRowElement`），
 * 因此这里沿祖先找"**带 `file` 数据**的节点"，而不再依赖 `.file-body-item` 这个类名结构——
 * 类名是渲染细节，`file` 才是数据契约。
 */
export const fileItemElementOf = function (
	target: Element | null
): (HTMLElement & { file?: unknown }) | null {
	let node: Element | null = target;
	while (node !== null) {
		const candidate = node as HTMLElement & { file?: unknown };
		if (candidate.file !== undefined) return candidate;
		node = node.parentElement;
	}
	return null;
};
