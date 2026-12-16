<template>
	<YMWindowFrame
		ref="ym"
		:id="props.id"
		:focusable-selector="focusableSelector"
		:localize="localizeAdapter"
		:show-apply="showApply"
		:buttons-id-prefix="buttonsIdPrefix"
		:no-buttons="noButtons"
		:confirm-disabled="confirmDisabled"
		:scrollable="scrollable"
		@open="emit('open')"
		@close="emit('close', $event)"
		@closed="emit('closed')"
		@resize="emit('resize')"
		@confirm="emit('confirm')"
		@apply="emit('apply')"
	>
		<template #title>
			<slot name="title" />
		</template>
		<slot />
	</YMWindowFrame>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { YMWindowFrame } from '@yami/ui-kit';
import { Layout } from '@app/engine/layout/layout';
import { getLocalStore } from '@app/stores/local';
import { setLocalElement, type LocalComponentItem } from '@app/localize/dom-localizer';
import { templateLocalizedKeys } from '@app/localize/template-localized';
import { onLocalize as onLocalizeRequest } from '@app/localize/localize-event';
import { registerWindowElement, unregisterWindowElement } from '@app/tools/tool-window-host';
import { Window } from '@app/tools/window-object.ts';
import { useEventListener } from '@app/composables/useEventListener';

interface Props {
	id?: string;
	showApply?: boolean;
	buttonsIdPrefix?: string;
	noButtons?: boolean;
	confirmDisabled?: boolean;
	/** 内容超出时滚动（字段多的窗口兜底）。 */
	scrollable?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
	showApply: false,
	buttonsIdPrefix: '',
	noButtons: false,
	confirmDisabled: false,
	scrollable: false
});

const focusableSelector = computed<string>(() => Layout.focusableSelector as string);
const localizeAdapter = computed(() => ({
	components: getLocalStore().components,
	setElement: (el: Element, item: unknown) => {
		const id = (el as HTMLElement).id;
		if (id && templateLocalizedKeys.has(id)) return;
		setLocalElement(el as HTMLElement, item as LocalComponentItem);
	}
}));

const ym = ref<{
	root: HTMLElement | null;
	open(): void;
	close(): boolean;
	maximize(): void;
	unmaximize(): void;
	focus(): void;
	blur(): void;
	setTitle(text: string): void;
	setSize(width: number, height: number): void;
	setHeight(height: number): void;
	absolute(left: number, top: number): void;
	setPosition(x: number, y: number, r: DOMRect): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
} | null>(null);

const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);

const open = (): void => ym.value?.open();
const close = (): boolean => ym.value?.close() ?? false;
const maximize = (): void => ym.value?.maximize();
const unmaximize = (): void => ym.value?.unmaximize();
const focus = (): void => ym.value?.focus();
const blur = (): void => ym.value?.blur();
const setTitle = (text: string): void => ym.value?.setTitle(text);
const setSize = (width: number, height: number): void => ym.value?.setSize(width, height);
const setHeight = (height: number): void => ym.value?.setHeight(height);
const absolute = (left: number, top: number): void => ym.value?.absolute(left, top);
const setPosition = (x: number, y: number, r: DOMRect): void => ym.value?.setPosition(x, y, r);
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

const emit = defineEmits<{
	confirm: [];
	apply: [];
	cancel: [];
	open: [];
	close: [event: Event];
	closed: [];
	resize: [];
}>();

defineExpose({
	open,
	close,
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
});

/** 把语言表里与本窗口相关的条目刷到 DOM 上。 */
const onLocalize = (): void => {
	const store = getLocalStore();
	if (!store.components) return;
	const components = store.components as Record<string, LocalComponentItem>;
	const rootEl = root.value;
	if (!rootEl) return;
	const ids = new Set<string>([rootEl.id]);
	rootEl.querySelectorAll<HTMLElement>('[id]').forEach((n) => ids.add(n.id));
	for (const id of ids) {
		if (templateLocalizedKeys.has(id)) continue;
		const item = components[id];
		if (item) {
			const element =
				rootEl.id === id
					? rootEl
					: (rootEl.querySelector(`#${CSS.escape(id)}`) as HTMLElement);
			if (element) setLocalElement(element, item);
		}
	}
	for (const buttonName of ['confirm', 'cancel', 'apply'] as const) {
		const item = components[`[${buttonName}]`];
		if (!item) continue;
		rootEl.querySelectorAll<HTMLElement>(`[name="${buttonName}"]`).forEach((el) => {
			setLocalElement(el, item);
		});
	}
};

useEventListener(window, 'localize', onLocalize);

onMounted(() => {
	const el = root.value;
	if (!el) return;
	registerWindowElement(props.id);
	// 本地化事件契约：标题由控件自己应用（元素只负责 textContent / tip / label）
	onLocalizeRequest(el, (detail) => {
		if (detail.kind === 'title' && detail.text !== undefined) setTitle(detail.text);
	});
	for (const button of el.querySelectorAll<HTMLElement>('[name="cancel"]')) {
		button.addEventListener('click', () => {
			if (el.id !== '') Window.close!(el.id);
		});
	}
	onLocalize();
});

onBeforeUnmount(() => unregisterWindowElement(props.id));
</script>
