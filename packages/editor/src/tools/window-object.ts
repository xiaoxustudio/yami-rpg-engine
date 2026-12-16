import { $, queryElementsByIds } from '@app/utils/dom';
import { shellNodes } from '@app/composables/shell-nodes';
import { addClass, removeClass } from '@app/utils/element-utils';
import { getWindowKeydowns } from '@app/tools/window-keydown-registry';
import { getLazyWindow } from '@app/tools/window-registry';
import { DynamicShape } from '@app/types/shapes.ts';
import { getConfirmationStore } from '@app/stores/confirmation';
import { getWindowStore } from '@app/stores/window';
import { getWindowHandle } from '@app/composables/window-handles';
import type { YamiElement } from '@app/types/element-api';
import { setWindowFramesLengthProvider } from '@yami/ui-kit';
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
};

interface WindowShape extends DynamicShape {
	readonly ambient: YamiElement;
	readonly frames: HTMLElement[];
	appendFrame: ((element: HTMLElement) => boolean) | null;
	removeFrame: ((element: HTMLElement) => boolean) | null;
	frameCount: (() => number) | null;
	frameElement: ((index: number) => HTMLElement | null) | null;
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
	get frames() {
		return frameIds()
			.map((id) => resolveFrame(id))
			.filter((frame): frame is HTMLElement & WindowFrame => frame !== undefined);
	},
	appendFrame: null,
	removeFrame: null,
	frameCount: null,
	frameElement: null,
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

function resolveFrame(id: string): (HTMLElement & WindowFrame) | undefined {
	const handleRoot = getWindowHandle(id)?.root;
	if (handleRoot) return handleRoot as HTMLElement & WindowFrame;
	const dom = queryElementsByIds([id])[0];
	return dom instanceof HTMLElement ? (dom as HTMLElement & WindowFrame) : undefined;
}

function frameIds(): string[] {
	return getWindowStore().stack;
}

function getTopFrame(): (HTMLElement & WindowFrame) | undefined {
	const ids = frameIds();
	return ids.length > 0 ? resolveFrame(ids[ids.length - 1]) : undefined;
}

Window.open = function (this: typeof Window, id: string) {
	purgeStaleFrames();
	const stack = getWindowStore().stack;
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
		if (modalActive() && stack.length === 0) {
			deactivateModalMode();
		}
		return;
	}

	if (stack.includes(element.id) && !element.classList.contains('open')) {
		const hiddenIndex = stack.indexOf(element.id);
		stack.splice(hiddenIndex, 1);
		console.warn('[window] reopen hidden stacked frame:', element.id);
		if (stack.length === 0 && modalActive()) {
			deactivateModalMode();
		}
	}

	const topId = stack[stack.length - 1];
	const topFrame = topId ? resolveFrame(topId) : undefined;
	if (
		!stack.includes(element.id) &&
		stack.length > 0 &&
		topFrame &&
		!topFrame.classList.contains('open')
	) {
		stack.pop();
		console.warn('[window] purged hidden top frame:', topFrame.id);
		if (stack.length === 0 && modalActive()) {
			deactivateModalMode();
		}
	}

	const { activeElement } = document;
	if (!stack.includes(element.id)) {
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
				const ids = frameIds();
				if (active === activeElement && ids[ids.length - 1] === element.id) {
					(Title.target as HTMLElement & { focus(options?: FocusOptions): void }).focus({
						preventScroll: true
					});
				}
			});
		}
	} else if (element.classList.contains('open')) {
		const index = stack.indexOf(element.id);
		if (index !== stack.length - 1) {
			stack.splice(index, 1);
			stack.push(element.id);
		}
		element.style.zIndex = String(stack.length);
		Window.ambient.update();
		getWindowHandle(element.id)?.focus?.();
	}
};

Window.close = function (this: typeof Window, id: string | null = null) {
	purgeStaleFrames();
	const stack = getWindowStore().stack;
	if (stack.length === 0) {
		if (modalActive()) {
			deactivateModalMode();
		}
		return;
	}

	const topId = stack[stack.length - 1];
	const element = resolveFrame(topId);
	if (!element) {
		return;
	}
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
		if (modalActive() && stack.length === 0) {
			deactivateModalMode();
		}
	}
};

Window.closeById = function (this: typeof Window, id: string) {
	purgeStaleFrames();
	const stack = getWindowStore().stack;
	if (!stack.includes(id)) return;
	const element = resolveFrame(id);
	if (!element) return;
	if (getWindowHandle(element.id)?.close?.()) {
		if (element.id === 'confirmation') {
			getConfirmationStore().clear();
		}
		if (getWindowStore().overlapRoot === element) {
			this.setPositionMode!('center');
		}
		if (modalActive() && stack.length === 0) {
			deactivateModalMode();
		}
	}
};

Window.closeAll = function (this: typeof Window) {
	const ids = [...frameIds()].reverse();
	for (const id of ids) {
		if (!frameIds().includes(id)) continue;
		const handle = getWindowHandle(id);
		const enabled = handle?.closeEventEnabled ?? true;
		if (handle) handle.closeEventEnabled = false;
		this.close!(id);
		if (handle) handle.closeEventEnabled = enabled;
	}
};

Window.isWindowOpen = function (this: typeof Window, id: string) {
	return frameIds().includes(id);
};

Window.getTopWindow = function (this: typeof Window) {
	return getTopFrame();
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
				const ids = frameIds();
				const length = ids.length;
				if (length === 0) return;
				store.overlapRoot = resolveFrame(ids[length - 1]) ?? null;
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
		return handle?.triggerConfirm?.() ?? false;
	}
	return handle?.triggerApply?.() ?? false;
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
				const frame = Window.getTopWindow!();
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
				const frame = Window.getTopWindow!();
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
	const ids = frameIds();
	const { ambient } = Window;
	let i = ids.length;
	while (--i >= 0) {
		const handle = getWindowHandle(ids[i]);
		if (handle?.enableAmbient) {
			addClass(ambient, 'open');
			ambient.style.zIndex = (i + 1).toString();
			return;
		}
	}
	removeClass(ambient, 'open');
};

const windowBridgeKeys = ['positionMode', 'absolutePos', 'overlapRoot', 'activeElement'] as const;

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
	getWindowStore().modal = true;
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
	getWindowStore().modal = false;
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

const modalActive = (): boolean => getWindowStore().modal;

const purgeStaleFrames = (allowHidden = false): void => {
	const stack = getWindowStore().stack;
	const stale: string[] = [];
	for (let i = stack.length - 1; i >= 0; i--) {
		const id = stack[i];
		const frame = resolveFrame(id);
		const detached = !frame || !document.contains(frame);
		const hidden = allowHidden && !!frame && !frame.classList.contains('open');
		if (detached || hidden) {
			stale.push(id);
			stack.splice(i, 1);
		}
	}
	if (stale.length === 0) return;
	console.warn('[window] purged stale frames:', stale.join(', '));
	if (stack.length === 0 && modalActive()) {
		deactivateModalMode();
	} else if (stack.length > 0) {
		getWindowHandle(stack[stack.length - 1])?.focus?.();
	}
};

Window.appendFrame = (element: HTMLElement) => {
	const stack = getWindowStore().stack;
	if (stack.includes(element.id)) {
		console.warn('[window] append duplicate:', element.id);
		return false;
	}
	purgeStaleFrames();
	try {
		if (stack.length === 0) {
			activateModalMode();
		} else {
			const top = resolveFrame(stack[stack.length - 1]);
			if (top) getWindowHandle(top.id)?.blur?.();
		}
	} catch (error) {
		console.error('[window] frames.append error:', error);
	}
	stack.push(element.id);
	return true;
};

Window.removeFrame = (element: HTMLElement) => {
	const stack = getWindowStore().stack;
	const index = stack.indexOf(element.id);
	if (index === -1) {
		const isWindowFrame =
			element instanceof HTMLElement && element.classList.contains('window-frame');
		if (isWindowFrame && document.contains(element)) {
			purgeStaleFrames();
			if (stack.length === 0) {
				deactivateModalMode();
			}
			return true;
		}
		console.warn('[window] frames.remove: element not in stack', element.id);
		return false;
	}
	try {
		const closingOpen = element.classList.contains('open');
		stack.splice(index, 1);
		purgeStaleFrames(closingOpen);
		if (stack.length === 0) {
			deactivateModalMode();
		} else {
			const topId = stack[stack.length - 1];
			const top = resolveFrame(topId);
			getWindowHandle(topId)?.focus?.();
			top?.focus();
		}
	} catch (error) {
		console.error('[window] frames.remove restore error:', error);
		if (stack.length === 0) {
			document.body.style.pointerEvents = 'inherit';
			getWindowStore().modal = false;
		}
	}
	return true;
};

Window.frameCount = () => getWindowStore().stack.length;

Window.frameElement = (index: number) => {
	const stack = getWindowStore().stack;
	const id = stack[index];
	return id ? (resolveFrame(id) ?? null) : null;
};

Reflect.set(window, 'Window', Window);

setWindowFramesLengthProvider(() => getWindowStore().stack.length + 1);
