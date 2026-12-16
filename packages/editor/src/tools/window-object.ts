import { $, queryElementsByIds } from '@app/utils/dom';
import { shellNodes } from '@app/composables/shell-nodes';
import { addClass, removeClass } from '@app/utils/element-utils';
import { getWindowKeydowns } from '@app/tools/window-keydown-registry';
import { getLazyWindow } from '@app/tools/window-registry';
import { DynamicShape } from '@app/types/shapes.ts';
import { getConfirmationStore } from '@app/stores/confirmation';
import { nextTick } from 'vue';
import {
	ensureToolWindow,
	hasToolWindowLoader,
	isToolWindowHostActive,
	isToolWindowReady,
	mountToolWindow
} from './tool-window-host';

const pendingToolWindowOpens = new Set<string>();

const Layout = getLazyWindow('layout', () =>
	import('@app/tools/window-cluster').then((m) => m.Layout)
);
const Title = getLazyWindow('title', () =>
	import('@app/tools/window-cluster').then((m) => m.Title)
);

type WindowFrame = HTMLElement & {
	open(): unknown;
	close(): boolean;
	closeEventEnabled: boolean;
	enableAmbient: boolean;
};

interface WindowShape extends DynamicShape {
	readonly ambient: YamiElement;
	frames: HTMLElement[] & {
		append(element: HTMLElement): boolean;
		remove(element: HTMLElement): boolean;
	};
	initialize: (() => void) | null;
	open: ((id: string) => void) | null;
	openWith: ((id: string, prepare?: (() => void) | null) => void) | null;
	close: ((id?: string | null) => void) | null;
	closeById: ((id: string) => void) | null;
	closeAll: (() => void) | null;
	isWindowOpen: ((id: string) => boolean) | null;
	getTopWindow: (() => HTMLElement | undefined) | null;
	setPositionMode: ((mode: string) => void) | null;
	saveActiveElement: (() => void) | null;
	restoreActiveElement: (() => void) | null;
	refocus: (() => void) | null;
	confirm:
		| ((
				options: { message?: string; close?: () => void },
				items: Array<{ label?: string; click?: () => void }>
		  ) => void)
		| null;
	keydown: ((event: KeyboardEvent) => void) | null;
	cancel: ((event: Event) => void) | null;
}

export const Window: WindowShape = {
	get ambient() {
		return $('#window-ambient');
	},
	frames: [] as HTMLElement[] as HTMLElement[] & {
		append(element: HTMLElement): boolean;
		remove(element: HTMLElement): boolean;
	},
	initialize: null,
	open: null,
	openWith: null,
	close: null,
	closeById: null,
	closeAll: null,
	isWindowOpen: null,
	getTopWindow: null,
	setPositionMode: null,
	saveActiveElement: null,
	restoreActiveElement: null,
	refocus: null,
	confirm: null,
	keydown: null,
	cancel: null
};

Window.initialize = function (this: typeof Window) {
	void this;
};

/**
 * 打开窗口，并在**控件可用之后**执行 `prepare`。
 *
 * `Window.open()` 只保证同一 tick 完成 render：控件 API 是组件 `onMounted` 里接线的，
 * 首次打开时紧接着写控件（`loadItems` / `setForm` / `style`）会静默丢失甚至抛错。
 * 这里把「懒挂载 → 控件接线 → 写控件 → 显示窗口」串成一条路径，调用方不必再自己等。
 */
Window.openWith = function (this: typeof Window, id: string, prepare: (() => void) | null = null) {
	if (isToolWindowReady(id)) {
		prepare?.();
		Window.open!(id);
		return;
	}
	if (!hasToolWindowLoader(id) || !isToolWindowHostActive()) {
		// 非宿主窗口（模板常驻）或宿主未就绪：没有可等待的挂载，保持「先写后开」的旧顺序
		prepare?.();
		Window.open!(id);
		return;
	}
	void ensureToolWindow(id).then(async (mounted) => {
		if (!mounted) {
			prepare?.();
			Window.open!(id);
			return;
		}
		// 等 onMounted 里的控件 API 接线完成
		await nextTick();
		prepare?.();
		Window.open!(id);
	});
};

/**
 * 取窗口根元素：**只按 DOM id 找**。
 *
 * 以前先查 `windowShellEls` 再回退 DOM 并回填缓存。窗口侧迁到控件/节点表后，这张注册表已经
 * 没有别的读者（所有 `registryRef` 都已移除），留着它只会让「谁是当前窗口根」有两个真源。
 * 窗口根天生就有稳定 id（`WindowFrame` 的 id、ui-kit `YM*` 窗口的 id），按 id 查足够。
 */
function findWindowElement(id: string): (HTMLElement & WindowFrame) | undefined {
	const dom = queryElementsByIds([id])[0];
	if (!(dom instanceof HTMLElement)) return undefined;
	return dom as HTMLElement & WindowFrame;
}

Window.open = function (this: typeof Window, id: string) {
	const frames = this.frames;
	purgeStaleFrames();
	let element = findWindowElement(id);
	if (!element && mountToolWindow(id)) {
		element = findWindowElement(id);
		if (!element && !pendingToolWindowOpens.has(id)) {
			pendingToolWindowOpens.add(id);
			void nextTick().then(() => {
				pendingToolWindowOpens.delete(id);
				if (findWindowElement(id)) Window.open!(id);
				else console.warn('[window] open: element not found after mount:', id);
			});
			return;
		}
	}
	if (!element) {
		if (pendingToolWindowOpens.has(id)) return;
		if (hasToolWindowLoader(id)) {
			pendingToolWindowOpens.add(id);
			void ensureToolWindow(id)
				.then((mounted) => {
					pendingToolWindowOpens.delete(id);
					if (!mounted) {
						console.warn('[window] open: tool loader failed:', id);
						return;
					}
					if (findWindowElement(id)) {
						Window.open!(id);
						return;
					}
					void nextTick().then(() => {
						if (findWindowElement(id)) Window.open!(id);
						else console.warn('[window] open: element not found after load:', id);
					});
				})
				.catch((error: unknown) => {
					pendingToolWindowOpens.delete(id);
					console.warn('[window] open: tool load failed:', id, error);
				});
			return;
		}
		console.warn('[window] open: element not found:', id);
		if (modalActive() && frames.length === 0) {
			deactivateModalMode();
		}
		return;
	}

	if (frames.includes(element) && !element.classList.contains('open')) {
		const hiddenIndex = frames.indexOf(element);
		frames.splice(hiddenIndex, 1);
		getWindowStore().syncStack(frames.map((f) => f.id));
		console.warn('[window] reopen hidden stacked frame:', element.id);
		if (frames.length === 0 && modalActive()) {
			deactivateModalMode();
		}
	}

	if (
		!frames.includes(element) &&
		frames.length > 0 &&
		frames[frames.length - 1] instanceof HTMLElement &&
		!frames[frames.length - 1].classList.contains('open')
	) {
		const ghost = frames.pop();
		getWindowStore().syncStack(frames.map((f) => f.id));
		console.warn('[window] purged hidden top frame:', ghost?.id);
		if (frames.length === 0 && modalActive()) {
			deactivateModalMode();
		}
	}

	const { activeElement } = document;
	if (!frames.includes(element)) {
		getWindowHandle(element.id)?.open?.();
		if (!Title.target) {
			Title.target = shellNodes.pickHandle('title')?.element() as typeof Title.target;
		}
		if (Title.target) {
			Title.target.tabIndex = -1;
			(Title.target as HTMLElement & { focus(options?: FocusOptions): void }).focus({
				preventScroll: true
			});
			setTimeout(() => {
				const active = document.activeElement;
				if (active === activeElement && frames[frames.length - 1] === element) {
					(Title.target as HTMLElement & { focus(options?: FocusOptions): void }).focus({
						preventScroll: true
					});
				}
			});
		}
	} else if (element.classList.contains('open')) {
		const index = frames.indexOf(element);
		if (index !== frames.length - 1) {
			frames.splice(index, 1);
			frames.push(element);
			getWindowStore().syncStack(frames.map((f) => f.id));
		}
		element.style.zIndex = String(frames.length);
		Window.ambient.update();
		getWindowHandle(element.id)?.focus?.();
	}
};

Window.close = function (this: typeof Window, id: string | null = null) {
	const frames = this.frames;
	purgeStaleFrames();
	if (frames.length === 0) {
		if (modalActive()) {
			deactivateModalMode();
		}
		return;
	}

	const element = frames[frames.length - 1];
	if (id && id !== element.id) {
		return;
	}

	if (getWindowHandle(element.id)?.close?.()) {
		if (element.id === 'confirmation') {
			getConfirmationStore().clear();
		}
		window.scrollTo(0, 0);
		window.scrollTo(0, 0);
		if (getWindowStore().overlapRoot === element) {
			this.setPositionMode!('center');
		}
		if (modalActive() && frames.length === 0) {
			deactivateModalMode();
		}
	}
};

Window.closeById = function (this: typeof Window, id: string) {
	const frames = this.frames;
	purgeStaleFrames();
	const element = frames.find((frame) => frame.id === id) as WindowFrame | undefined;
	if (!element) return;
	if (getWindowHandle(element.id)?.close?.()) {
		if (element.id === 'confirmation') {
			getConfirmationStore().clear();
		}
		if (getWindowStore().overlapRoot === element) {
			this.setPositionMode!('center');
		}
		if (modalActive() && frames.length === 0) {
			deactivateModalMode();
		}
	}
};

Window.closeAll = function (this: typeof Window) {
	const frames = this.frames;
	let i = frames.length;
	while (--i >= 0) {
		const frame = frames[i];
		const enabled = (frame as WindowFrame).closeEventEnabled;
		(frame as WindowFrame).closeEventEnabled = false;
		this.close!(frame.id);
		(frame as WindowFrame).closeEventEnabled = enabled;
	}
};

Window.isWindowOpen = function (this: typeof Window, id: string) {
	for (const frame of this.frames) {
		if (frame.id === id) return true;
	}
	return false;
};

Window.getTopWindow = function (this: typeof Window) {
	const { frames } = this;
	if (frames.length !== 0) {
		return frames[frames.length - 1];
	}
	return undefined;
};

Window.setPositionMode = function (this: typeof Window, mode: string) {
	const store = getWindowStore();
	if (store.positionMode !== mode) {
		if (store.overlapRoot) {
			store.overlapRoot = null;
		}
		switch (mode) {
			case 'center':
				break;
			case 'absolute':
				break;
			case 'overlap': {
				const { frames } = this;
				const { length } = frames;
				if (length === 0) return;
				store.overlapRoot = frames[length - 1];
				break;
			}
		}
		store.positionMode = mode;
	}
};

Window.saveActiveElement = function (this: typeof Window) {
	const { activeElement } = document;
	if (activeElement !== null && activeElement !== document.body) {
		getWindowStore().activeElement = activeElement;
		(activeElement as HTMLElement).blur();
	}
};

Window.restoreActiveElement = function (this: typeof Window) {
	const store = getWindowStore();
	if (store.activeElement) {
		(store.activeElement as HTMLElement & { focus(options?: FocusOptions): void }).focus({
			preventScroll: true
		});
		store.activeElement = null;
	}
};

Window.refocus = function (this: typeof Window) {
	const active = document.activeElement;
	if (active !== document.body) {
		(active as HTMLElement | null)?.blur();
		(active as HTMLElement | null)?.focus();
	}
};

Window.confirm = function (
	this: typeof Window,
	options: { message?: string; close?: () => void },
	items: Array<{ label?: string; click?: () => void }>
) {
	getConfirmationStore().confirm(options, items);
};

const triggerWindowButton = (frame: HTMLElement, name: 'confirm' | 'apply'): boolean => {
	const handle = getWindowHandle(frame.id);
	if (name === 'confirm') {
		if (handle?.triggerConfirm) return handle.triggerConfirm();
	} else if (handle?.triggerApply) {
		return handle.triggerApply();
	}
	const button = frame.querySelector(`content-frame > button[name=${name}]`);
	if (!(button instanceof HTMLButtonElement)) return false;
	button.click();
	return true;
};

Window.keydown = function (this: typeof Window, event: KeyboardEvent) {
	if (event.altKey) {
		switch (event.code) {
			case 'F4':
				event.preventDefault();
				Window.refocus!();
				Window.close!();
				break;
		}
	} else {
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter': {
				const active = document.activeElement;
				if (active instanceof HTMLButtonElement && !(event.ctrlKey || event.metaKey)) {
					return;
				}
				const frames = Window.frames;
				const frame = frames[frames.length - 1];
				if (frame && triggerWindowButton(frame, 'confirm')) {
					event.preventDefault();
					if (active !== document.body) {
						(active as HTMLElement | null)?.blur();
					}
				}
				break;
			}
			case 'KeyS': {
				if (!(event.ctrlKey || event.metaKey)) return;
				const frames = Window.frames;
				const frame = frames[frames.length - 1];
				if (frame && triggerWindowButton(frame, 'apply')) {
					const active = document.activeElement;
					if (active !== document.body) {
						(active as HTMLElement | null)?.blur();
						(active as HTMLElement | null)?.focus();
					}
				}
				break;
			}
			case 'Escape':
				Window.refocus!();
				Window.close!();
				break;
		}
	}
};

Window.cancel = function (this: typeof Window, event: Event) {
	let element = (event.target as HTMLElement).parentNode;
	while (element) {
		if ((element as HTMLElement).classList.contains('window-frame')) {
			return Window.close!((element as HTMLElement).id);
		} else {
			element = element.parentNode;
		}
	}
};

Window.ambient.update = function (this: typeof Window) {
	const { frames } = Window;
	const { ambient } = Window;
	let i = frames.length;
	while (--i >= 0) {
		const frame = frames[i];
		if ((frame as WindowFrame).enableAmbient) {
			addClass(ambient, 'open');
			ambient.style.zIndex = (i + 1).toString();
			return;
		}
	}
	removeClass(ambient, 'open');
};

const windowBridgeKeys = ['positionMode', 'absolutePos', 'overlapRoot', 'activeElement'] as const;
import { getWindowStore } from '@app/stores/window';
import type { YamiElement } from '@app/types/element-api';
import { getWindowHandle } from '@app/composables/window-handles';

for (const key of windowBridgeKeys) {
	Object.defineProperty(Window, key, {
		get: () => getWindowStore()[key],
		set: (value: unknown) => {
			Reflect.set(getWindowStore(), key, value);
		},
		configurable: true
	});
}

const activateModalMode = (): void => {
	document.body.style.pointerEvents = 'none';
	try {
		Title.pointermove?.({ target: null });
	} catch (e: unknown) {
		console.error('[window] activate Title.pointermove error:', e);
	}
	try {
		Window.saveActiveElement!();
	} catch (e: unknown) {
		console.error('[window] activate saveActiveElement error:', e);
	}
	try {
		Layout.disableFocusableElements?.();
	} catch (e: unknown) {
		console.error('[window] activate disableFocusableElements error:', e);
	}
	try {
		(document.activeElement as HTMLElement | null)?.blur();
	} catch (e: unknown) {
		console.error('[window] activate blur error:', e);
	}
	for (const handler of getWindowKeydowns()) {
		window.removeEventListener('keydown', handler);
	}
	window.removeEventListener('keydown', Window.keydown!);
	window.addEventListener('keydown', Window.keydown!);
};

const deactivateModalMode = (): void => {
	document.body.style.pointerEvents = 'inherit';
	try {
		Title.pointerenter?.();
	} catch (e: unknown) {
		console.error('[window] deactivate Title.pointerenter error:', e);
	}
	try {
		Window.restoreActiveElement!();
	} catch (e: unknown) {
		console.error('[window] deactivate restoreActiveElement error:', e);
	}
	try {
		Layout.enableFocusableElements();
	} catch (e: unknown) {
		console.error('[window] deactivate enableFocusableElements error:', e);
	}
	for (const handler of getWindowKeydowns()) {
		window.addEventListener('keydown', handler);
	}
	window.removeEventListener('keydown', Window.keydown!);
};

const frames = Window.frames;

const modalActive = (): boolean => document.body.style.pointerEvents === 'none';

const purgeStaleFrames = (allowHidden = false): void => {
	const stale: string[] = [];
	for (let i = frames.length - 1; i >= 0; i--) {
		const frame = frames[i];
		const detached = !(frame instanceof HTMLElement) || !document.contains(frame);
		const hidden =
			allowHidden && frame instanceof HTMLElement && !frame.classList.contains('open');
		if (detached || hidden) {
			stale.push(frame?.id ?? '?');
			frames.splice(i, 1);
		}
	}
	if (stale.length === 0) return;
	console.warn('[window] purged stale frames:', stale.join(', '));
	try {
		getWindowStore().syncStack(frames.map((f) => f.id));
	} catch (error) {
		console.error('[window] frames.syncStack error:', error);
	}
	if (frames.length === 0 && modalActive()) {
		deactivateModalMode();
	} else if (frames.length > 0) {
		getWindowHandle(frames[frames.length - 1].id)?.focus?.();
	}
};

Object.defineProperty(frames, 'append', {
	configurable: true,
	value: (element: HTMLElement) => {
		if (frames.includes(element)) {
			console.warn('[window] append duplicate:', element.id);
			return false;
		}
		purgeStaleFrames();
		try {
			if (frames.length === 0) {
				activateModalMode();
			} else {
				getWindowHandle(frames[frames.length - 1].id)?.blur?.();
			}
		} catch (error) {
			console.error('[window] frames.append error:', error);
		}
		frames.push(element);
		try {
			getWindowStore().syncStack(frames.map((f) => f.id));
		} catch (error) {
			console.error('[window] frames.syncStack error:', error);
		}
		return true;
	}
});
Object.defineProperty(frames, 'remove', {
	configurable: true,
	value: (element: HTMLElement) => {
		const index = frames.indexOf(element);
		if (index === -1) {
			// HMR 会替换窗口根元素：栈里留下的还是被替换掉的旧节点（已 detached）。
			// 对新根元素调用 remove 不能直接失败，否则 `open` 类不会被移除、也拿不到 closed 事件，
			// 窗口看起来就「关不掉」。这里先清掉陈旧节点，再按已移除处理。
			const isWindowFrame =
				element instanceof HTMLElement && element.classList.contains('window-frame');
			if (isWindowFrame && document.contains(element)) {
				purgeStaleFrames();
				if (frames.length === 0) {
					deactivateModalMode();
				}
				return true;
			}
			console.warn('[window] frames.remove: element not in stack', element.id);
			return false;
		}
		try {
			const closingOpen = element.classList.contains('open');
			frames.splice(index, 1);
			purgeStaleFrames(closingOpen);
			getWindowStore().syncStack(frames.map((f) => f.id));
			if (frames.length === 0) {
				deactivateModalMode();
			} else {
				// 恢复焦点是 DOM 语义：让浏览器把焦点还给下层窗口元素
				getWindowHandle(frames[frames.length - 1].id)?.focus?.();
				frames[frames.length - 1].focus();
			}
		} catch (error) {
			console.error('[window] frames.remove restore error:', error);
			if (frames.length === 0) {
				document.body.style.pointerEvents = 'inherit';
			}
		}
		return true;
	}
});

Reflect.set(window, 'Window', Window);

import { setWindowFramesLengthProvider } from '@yami/ui-kit';
setWindowFramesLengthProvider(() => Window.frames.length + 1);
