<template>
	<section
		v-if="ui.open"
		id="ai-assistant"
		ref="panelEl"
		:style="{ left: `${left}px`, top: `${top}px`, zIndex: panelZ }"
		@keydown="onPanelKeydown"
	>
		<header id="ai-assistant-head" @pointerdown="onHeadPointerdown">
			<span id="ai-assistant-title">{{ t('components.ai-assistant-window.title') }}</span>
			<button
				id="ai-assistant-close"
				type="button"
				:title="t('components.ai-assistant-close.tip')"
				@click.stop="onClose"
			>
				×
			</button>
		</header>
		<div id="ai-assistant-body">
			<EventAssistant ref="panelRef" @vue:mounted="onPanelMounted" />
		</div>
	</section>
</template>

<script setup lang="ts">
import {
	computed,
	defineAsyncComponent,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	watch
} from 'vue';
import { useI18n } from 'vue-i18n';
import { Editor } from '@app/services/project/editor.ts';
import { getAssistantUiStore } from '@app/stores/assistant-ui';
import { getEditorStore } from '@app/stores/editor';
import { getWindowStore } from '@app/stores/window';
import { onCustom } from '@app/events/custom-events';

interface PanelApi {
	refresh: () => void;
	focusComposer: () => void;
}

const EventAssistant = defineAsyncComponent(
	() => import('@app/components/event-assistant/EventAssistant.vue')
);

const { t } = useI18n();
const ui = getAssistantUiStore();
const editorState = getEditorStore();
const windowState = getWindowStore();

const PANEL_WIDTH = 420;
const SCREEN_MARGIN = 8;
const HEAD_HEIGHT = 28;
const DEFAULT_TOP = 64;

const panelRef = ref<PanelApi | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const left = ref(0);
const top = ref(DEFAULT_TOP);
let positioned = false;
let openedOnce = false;

const panelZ = computed(() => {
	const stack = windowState.stack;
	if (stack[stack.length - 1] === 'confirmation') {
		return String(Math.max(1, stack.length - 1));
	}
	return '60';
});

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

function panelHeight(): number {
	return panelEl.value?.offsetHeight ?? 0;
}

function maxLeft(): number {
	return Math.max(SCREEN_MARGIN, window.innerWidth - PANEL_WIDTH - SCREEN_MARGIN);
}

function maxTop(): number {
	const height = panelHeight();
	const limit = height > 0 ? height : 680;
	return Math.max(SCREEN_MARGIN + HEAD_HEIGHT, window.innerHeight - limit - SCREEN_MARGIN);
}

function storedPosition(): { left: number; top: number } | null {
	const stored = editorState.config?.assistant?.panel;
	if (!stored) return null;
	if (!Number.isFinite(stored.left) || !Number.isFinite(stored.top)) return null;
	return stored;
}

function syncPosition(): void {
	const stored = storedPosition();
	if (stored) {
		left.value = clamp(stored.left, SCREEN_MARGIN, maxLeft());
		top.value = clamp(stored.top, SCREEN_MARGIN + HEAD_HEIGHT, maxTop());
		return;
	}
	left.value = maxLeft();
	top.value = clamp(DEFAULT_TOP, SCREEN_MARGIN + HEAD_HEIGHT, maxTop());
}

function savePosition(): void {
	const config = editorState.config;
	if (!config) return;
	config.assistant = {
		...config.assistant,
		panel: { left: left.value, top: top.value }
	};
	Editor.saveConfig!();
}

type DragState = {
	pointerId: number;
	startX: number;
	startY: number;
	startLeft: number;
	startTop: number;
} | null;

let drag: DragState = null;

function onHeadPointerdown(event: PointerEvent): void {
	if (event.button !== 0) return;
	const target = event.target;
	if (target instanceof Element && target.closest('button')) return;
	const head = event.currentTarget as HTMLElement;
	drag = {
		pointerId: event.pointerId,
		startX: event.clientX,
		startY: event.clientY,
		startLeft: left.value,
		startTop: top.value
	};
	head.setPointerCapture(event.pointerId);
	window.addEventListener('pointermove', onPointerMove);
	window.addEventListener('pointerup', onPointerUp);
	window.addEventListener('pointercancel', onPointerUp);
	event.preventDefault();
	event.stopPropagation();
}

function onPointerMove(event: PointerEvent): void {
	if (!drag) return;
	left.value = clamp(drag.startLeft + event.clientX - drag.startX, SCREEN_MARGIN, maxLeft());
	top.value = clamp(
		drag.startTop + event.clientY - drag.startY,
		SCREEN_MARGIN + HEAD_HEIGHT,
		maxTop()
	);
}

function onPointerUp(): void {
	if (!drag) return;
	drag = null;
	window.removeEventListener('pointermove', onPointerMove);
	window.removeEventListener('pointerup', onPointerUp);
	window.removeEventListener('pointercancel', onPointerUp);
	savePosition();
}

function clampPosition(): void {
	positioned = true;
	left.value = clamp(left.value, SCREEN_MARGIN, maxLeft());
	top.value = clamp(top.value, SCREEN_MARGIN + HEAD_HEIGHT, maxTop());
}

function onClose(): void {
	ui.closePanel();
}

function onPanelKeydown(event: KeyboardEvent): void {
	if (event.key !== 'Escape') return;
	event.preventDefault();
	event.stopPropagation();
	ui.closePanel();
}

function prepareAssistantSession(): void {
	void import('@app/stores/assistant')
		.then(({ getAssistantStore }) => {
			getAssistantStore().prepareFreshSession();
		})
		.catch(() => undefined);
}

function onPanelMounted(): void {
	void nextTick(() => {
		prepareAssistantSession();
		panelRef.value?.refresh();
		panelRef.value?.focusComposer();
	});
}

function onWindowKeydown(event: KeyboardEvent): void {
	if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.code !== 'KeyA') return;
	if (event.defaultPrevented) return;
	event.preventDefault();
	event.stopPropagation();
	ui.togglePanel();
}

function onResize(): void {
	if (!ui.open) return;
	clampPosition();
}

let offContext: (() => void) | null = null;

watch(
	() => ui.open,
	(open) => {
		if (!open) return;
		openedOnce = true;
		if (!positioned) syncPosition();
		else clampPosition();
		prepareAssistantSession();
		void nextTick(() => panelRef.value?.refresh());
	}
);

watch(
	() => editorState.state,
	(state) => {
		if (state !== 'open') {
			if (openedOnce) {
				void import('@app/stores/assistant')
					.then(({ getAssistantStore }) => {
						getAssistantStore().stop();
						getAssistantStore().syncProject();
					})
					.catch(() => undefined);
			}
			ui.resetForProject(false);
		} else {
			ui.resetForProject(true);
			syncPosition();
		}
	}
);

onMounted(() => {
	if (ui.open) {
		syncPosition();
		prepareAssistantSession();
	}
	window.addEventListener('keydown', onWindowKeydown, true);
	window.addEventListener('resize', onResize);
	offContext = onCustom('assistant-context-change', () => panelRef.value?.refresh());
});

onBeforeUnmount(() => {
	window.removeEventListener('keydown', onWindowKeydown, true);
	window.removeEventListener('resize', onResize);
	offContext?.();
	offContext = null;
});
</script>

<style lang="scss">
#ai-assistant {
	position: fixed;
	display: flex;
	flex-direction: column;
	width: 420px;
	height: min(680px, calc(100vh - 96px));
	overflow: hidden;
	background-color: var(--window-background);
	box-shadow: 0 4px 24px rgba(0, 0, 0, 0.55);
	outline: var(--window-outline);
	border-radius: 3px;
	pointer-events: auto;
}

#ai-assistant-head {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
	column-gap: 6px;
	box-sizing: border-box;
	height: 28px;
	padding: 0 4px 0 8px;
	background-color: var(--titlebar-background);
	cursor: move;
	user-select: none;
	-webkit-user-select: none;
}

#ai-assistant-title {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	color: var(--text-color);
	font-size: 12px;
	font-weight: bold;
	line-height: 28px;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#ai-assistant-close {
	position: static;
	flex: 0 0 auto;
	margin-left: auto;
	width: 24px;
	height: 24px;
	padding: 0;
	background: none;
	border: var(--tab-item-border);
	border-radius: 2px;
	color: var(--text-color);
	cursor: pointer;
	font-family: inherit;
	font-size: 14px;
	line-height: 22px;
	text-align: center;
}

#ai-assistant-close:hover {
	background-color: var(--tab-item-background-hover);
}

#ai-assistant-body {
	position: relative;
	flex: 1 1 auto;
	min-height: 0;
}
</style>
