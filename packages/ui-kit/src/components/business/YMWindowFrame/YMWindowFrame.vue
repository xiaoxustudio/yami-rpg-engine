<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import {
	clamp,
	addClass,
	removeClass,
	hasClass,
	rect,
	rasterize,
	focusWithOptions
} from '@ui-kit/utils/dom';
import {
	clearWindowHandle,
	setWindowHandle,
	type WindowHandle
} from '@ui-kit/utils/window-handles';
import { useEventListener } from '@ui-kit/composables/useEventListener';
import { WINDOW_LOCALIZE_KEY, type WindowLocalizeAdapter } from '@ui-kit/utils/localize-event';
import YMFormButtons from '@ui-kit/components/basic/YMFormButtons/YMFormButtons.vue';

interface WindowFrameHost {
	positionMode?: string;
	absolutePos?: { x: number; y: number };
	frames?: HTMLElement[] & {
		append(element: HTMLElement): boolean;
		remove(element: HTMLElement): boolean;
	};
	ambient?: { update(): void };
	close?(id?: string): void;
	appendFrame?(element: HTMLElement): boolean;
	removeFrame?(element: HTMLElement): boolean;
	frameCount?(): number;
	frameElement?(index: number): HTMLElement | null;
}

function getWindow(): WindowFrameHost | undefined {
	return (window as Window & { Window?: WindowFrameHost }).Window;
}

function appendFrame(W: WindowFrameHost | undefined, element: HTMLElement): boolean {
	if (W?.appendFrame) return W.appendFrame(element);
	return W?.frames?.append(element) ?? false;
}

function removeFrame(W: WindowFrameHost | undefined, element: HTMLElement): boolean {
	if (W?.removeFrame) return W.removeFrame(element);
	return W?.frames?.remove(element) ?? false;
}

function frameCount(W: WindowFrameHost | undefined): number {
	if (W?.frameCount) return W.frameCount();
	return W?.frames?.length ?? 0;
}

function frameAt(W: WindowFrameHost | undefined, index: number): HTMLElement | null {
	if (W?.frameElement) return W.frameElement(index);
	return W?.frames?.[index] ?? null;
}

interface Props {
	id?: string;
	focusableSelector?: string;
	localize?: WindowLocalizeAdapter | null;
	showApply?: boolean;
	buttonsIdPrefix?: string;
	noButtons?: boolean;
	confirmDisabled?: boolean;
	confirmLabel?: string;
	cancelLabel?: string;
	applyLabel?: string;
	/** 内容超出窗口高度时滚动，而不是被裁掉（字段多的窗口用作兜底）。 */
	scrollable?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
	focusableSelector: 'input, select, textarea, button',
	localize: null,
	showApply: false,
	buttonsIdPrefix: '',
	noButtons: false,
	confirmDisabled: false,
	confirmLabel: 'Confirm',
	cancelLabel: 'Cancel',
	applyLabel: 'Apply',
	scrollable: false
});

const emit = defineEmits<{
	open: [];
	close: [event: Event];
	closed: [];
	resize: [];
	maximize: [];
	unmaximize: [];
	confirm: [];
	apply: [];
}>();

const root = ref<HTMLElement | null>(null);
const injectedLocalize = inject(WINDOW_LOCALIZE_KEY, null);

const state = reactive({
	enableAmbient: true,
	activeElement: null as HTMLElement | null,
	focusableElements: null as HTMLElement[] | null,
	windowResize: null as ((event: Event) => void) | null,
	openEventEnabled: false,
	closeEventEnabled: false,
	closedEventEnabled: false,
	resizeEventEnabled: false,
	maximizeEventEnabled: false,
	unmaximizeEventEnabled: false
});

const resizeActive = ref(false);

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => {
	root.value?.addEventListener(type, listener, options);
	switch (type) {
		case 'open':
			state.openEventEnabled = true;
			break;
		case 'close':
			state.closeEventEnabled = true;
			break;
		case 'closed':
			state.closedEventEnabled = true;
			break;
		case 'resize':
			state.resizeEventEnabled = true;
			state.windowResize = (_event: Event) => {
				root.value?.dispatchEvent(new Event('resize'));
			};
			break;
		case 'maximize':
			state.maximizeEventEnabled = true;
			break;
		case 'unmaximize':
			state.unmaximizeEventEnabled = true;
			break;
	}
};

const computePosition = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const mode = element.getAttribute('mode');
	switch (mode ?? getWindow()?.positionMode) {
		case 'center':
			center();
			break;
		case 'absolute': {
			const pos = getWindow()?.absolutePos ?? { x: 0, y: 0 };
			absolute(pos.x, pos.y);
			break;
		}
		case 'overlap': {
			const W = getWindow();
			const parent = frameAt(W, frameCount(W) - 2);
			if (parent && parent instanceof HTMLElement) {
				overlap(parent);
			} else {
				center();
			}
			break;
		}
	}
};

const center = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const r = rect(element);
	const x = rasterize((window.innerWidth - r.width) / 2);
	const y = rasterize((window.innerHeight - r.height) / 2);
	setPosition(x, y, r);
};

const setHeight = (height: number): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	element.style.height = `${height}px`;
};

const setSize = (width: number, height: number): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	element.style.width = `${width}px`;
	element.style.height = `${height}px`;
};

const absolute = (left: number, top: number): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const r = rect(element);
	const x = rasterize(left);
	const y = rasterize(top);
	setPosition(x, y, r);
};

const overlap = (parent: HTMLElement): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const r = rect(element);
	const { left, top } = parent.style;
	const x = rasterize(parseFloat(left) + 24);
	const y = rasterize(parseFloat(top) + 24);
	setPosition(x, y, r);
};

const setPosition = (x: number, y: number, r: DOMRect): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	if (hasClass(document.body, 'border')) {
		const dpx = 1 / window.devicePixelRatio;
		x -= dpx;
		y -= dpx;
	}
	const xMax = window.innerWidth - r.width;
	const yMax = window.innerHeight - r.height;
	element.style.left = `${clamp(x, 0, xMax)}px`;
	element.style.top = `${clamp(y, 0, yMax)}px`;
};

const open = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const W = getWindow();
	if (appendFrame(W, element)) {
		W?.ambient?.update();
		addClass(element, 'open');
		computePosition();
		element.style.zIndex = String(frameCount(W));
		element.dispatchEvent(new Event('open'));
		if (state.resizeEventEnabled && hasClass(element, 'maximized')) {
			element.dispatchEvent(new Event('resize'));
			resizeActive.value = true;
		}
	} else if (!hasClass(element, 'open')) {
		addClass(element, 'open');
		W?.ambient?.update();
		element.style.zIndex = String(frameCount(W));
		element.dispatchEvent(new Event('open'));
	}
};

const close = (): boolean => {
	const element = root.value;
	if (!element) {
		return false;
	}
	if (state.closeEventEnabled) {
		try {
			if (
				!element.dispatchEvent(
					new Event('close', {
						cancelable: true
					})
				)
			) {
				return false;
			}
		} catch (error) {
			console.error('[window-frame] close event handler error:', error);
		}
	}
	const W = getWindow();
	if (removeFrame(W, element)) {
		W?.ambient?.update();
		removeClass(element, 'open');
		if (state.closedEventEnabled) {
			try {
				element.dispatchEvent(new Event('closed'));
			} catch (error) {
				console.error('[window-frame] closed event handler error:', error);
			}
		}
		if (state.resizeEventEnabled && hasClass(element, 'maximized')) {
			resizeActive.value = false;
		}
		if (document.activeElement !== document.body) {
			(document.activeElement as HTMLElement).blur();
		}
		return true;
	}
	return false;
};

const triggerConfirm = (): boolean => {
	const button = root.value?.querySelector('content-frame > button[name=confirm]');
	if (!(button instanceof HTMLButtonElement)) {
		return false;
	}
	button.click();
	return true;
};

const triggerApply = (): boolean => {
	const button = root.value?.querySelector('content-frame > button[name=apply]');
	if (!(button instanceof HTMLButtonElement)) {
		return false;
	}
	button.click();
	return true;
};

const maximize = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	if (addClass(element, 'maximized')) {
		element.style.left = '0';
		element.style.top = '0';
		if (state.maximizeEventEnabled) {
			element.dispatchEvent(new Event('maximize'));
		}
		if (state.resizeEventEnabled) {
			element.dispatchEvent(new Event('resize'));
			resizeActive.value = true;
		}
	}
};

const unmaximize = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	if (removeClass(element, 'maximized')) {
		computePosition();
		if (state.unmaximizeEventEnabled) {
			element.dispatchEvent(new Event('unmaximize'));
		}
		if (state.resizeEventEnabled) {
			element.dispatchEvent(new Event('resize'));
			resizeActive.value = false;
		}
	}
};

const focus = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	if (removeClass(element, 'blur')) {
		removeClass(element, 'translucent');
		const elements = state.focusableElements;
		if (elements) {
			for (const el of elements) {
				el.tabIndex += 1;
			}
		}
		state.focusableElements = null;
		if (state.activeElement) {
			focusWithOptions(state.activeElement, { preventScroll: true });
			state.activeElement = null;
		}
	}
};

const blur = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	if (addClass(element, 'blur')) {
		if (!hasClass(element, 'opaque') && !hasClass(element, 'maximized')) {
			addClass(element, 'translucent');
		}
		const selector = props.focusableSelector;
		const elements = element.querySelectorAll(selector);
		for (const el of elements) {
			(el as HTMLElement).tabIndex -= 1;
		}
		state.focusableElements = Array.from(elements) as HTMLElement[];
		if (document.activeElement !== document.body) {
			state.activeElement = document.activeElement as HTMLElement;
			state.activeElement.blur();
		}
	}
};

const setTitle = (text: string): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const titleBar = element.firstElementChild;
	if (
		titleBar instanceof HTMLElement &&
		(titleBar.tagName === 'TITLE-BAR' || titleBar.classList.contains('title-bar'))
	) {
		for (const childNode of titleBar.childNodes) {
			if (childNode instanceof Text && (childNode.nodeValue ?? '').trim() !== '') {
				childNode.nodeValue = text;
				return;
			}
		}
	}
};

defineExpose({
	open,
	close,
	triggerConfirm,
	triggerApply,
	maximize,
	unmaximize,
	focus,
	blur,
	setTitle,
	setSize,
	setHeight,
	absolute,
	setPosition,
	on,
	root
});

const windowHandle = {
	root: null as HTMLElement | null,
	get closeEventEnabled() {
		return state.closeEventEnabled;
	},
	set closeEventEnabled(value: boolean) {
		state.closeEventEnabled = value;
	},
	get enableAmbient() {
		return state.enableAmbient;
	},
	set enableAmbient(value: boolean) {
		state.enableAmbient = value;
	},
	open,
	close,
	triggerConfirm,
	triggerApply,
	maximize,
	unmaximize,
	focus,
	blur,
	setTitle,
	setSize,
	setHeight,
	absolute,
	setPosition,
	on
} as WindowHandle;

onBeforeUnmount(() => {
	clearWindowHandle(props.id ?? '', windowHandle);
});

const applyLocalization = (): void => {
	const element = root.value;
	if (!element) {
		return;
	}
	const local = props.localize ?? injectedLocalize;
	if (!local) {
		return;
	}
	const apply = (el: Element): void => {
		const item = local.components?.[el?.id];
		if (item) {
			local.setElement(el, item);
		}
	};
	apply(element);
	for (const el of element.querySelectorAll('[id]')) {
		apply(el);
	}
	for (const buttonName of ['confirm', 'cancel', 'apply'] as const) {
		const item = local.components?.[`[${buttonName}]`];
		if (!item) continue;
		element.querySelectorAll<HTMLElement>(`button[name="${buttonName}"]`).forEach((el) => {
			local.setElement(el, item);
		});
	}
};

useEventListener(window, 'localize', applyLocalization);

useEventListener(window, 'resize', (event) => state.windowResize?.(event), {
	enabled: resizeActive
});

onMounted(() => {
	const element = root.value as HTMLElement & { [k: string]: unknown };
	if (!element) {
		return;
	}
	applyLocalization();
	windowHandle.root = element;
	setWindowHandle(props.id ?? '', windowHandle);
	on('open', () => emit('open'));
	on('close', (event) => emit('close', event));
	on('closed', () => emit('closed'));
	on('resize', () => emit('resize'));
	on('maximize', () => emit('maximize'));
	on('unmaximize', () => emit('unmaximize'));
});
</script>

<template>
	<div
		class="window-frame"
		:class="{ scrollable: props.scrollable }"
		ref="root"
		:id="props.id"
		role="dialog"
	>
		<slot name="title" />
		<div class="content-frame">
			<slot />
		</div>
		<YMFormButtons
			v-if="!props.noButtons"
			:id-prefix="props.buttonsIdPrefix || props.id || ''"
			:show-apply="props.showApply"
			:confirm-disabled="props.confirmDisabled"
			:confirm-label="props.confirmLabel"
			:cancel-label="props.cancelLabel"
			:apply-label="props.applyLabel"
			@confirm="emit('confirm')"
			@apply="emit('apply')"
			@cancel="close()"
		/>
	</div>
</template>

<style module lang="scss">
:global(:where(.window-frame)) {
	display: none;
	position: fixed;
	box-shadow: var(--ym-shadow-window);
	background-color: var(--window-background);
	outline: var(--window-outline);
	overflow: hidden;
}

:global(:where(.window-frame.open)) {
	display: block;
	pointer-events: auto;
}

:global(:where(.window-frame.blur)) {
	pointer-events: none;
}

:global(:where(.window-frame.translucent)) {
	filter: opacity(75%);
}

:global(:where(.window-frame.maximized)) {
	width: 100% !important;
	height: 100% !important;
}

:global(:where(.window-frame > .content-frame)) {
	position: absolute;
	top: 28px;
	bottom: 0;
	width: 100%;
}

/* 字段多的窗口兜底：内容超出时滚动，而不是被 overflow:hidden 裁掉、被按钮压住 */
:global(:where(.window-frame.scrollable > .content-frame)) {
	overflow: auto;
}
</style>
