<template>
	<button
		v-if="visible"
		id="ai-assistant-ball"
		:class="{ dragging: dragging }"
		type="button"
		:style="{ left: `${ballLeft}px`, top: `${top}px` }"
		:title="t('components.ai-assistant-ball.tip')"
		@pointerdown="onPointerDown"
		@click.prevent
		@keydown.enter.prevent="ui.openPanel()"
		@keydown.space.prevent="ui.openPanel()"
	>
		<span id="ai-assistant-ball-label">AI</span>
	</button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Editor } from '@app/services/project/editor.ts';
import { getAssistantUiStore } from '@app/stores/assistant-ui';
import { getEditorStore } from '@app/stores/editor';

const BALL_SIZE = 46;
const EDGE = 6;
const MIN_TOP = 36;

const { t } = useI18n();
const ui = getAssistantUiStore();
const editorState = getEditorStore();

const viewport = ref({ width: window.innerWidth, height: window.innerHeight });
const side = ref<'left' | 'right'>('right');
const top = ref(0);
const draggingLeft = ref<number | null>(null);
const dragging = ref(false);

const visible = computed(() => editorState.state === 'open' && !ui.open && ui.keepBall);

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

function maxTop(): number {
	return Math.max(MIN_TOP, viewport.value.height - BALL_SIZE - EDGE);
}

function ballLeft(): number {
	if (draggingLeft.value !== null) return draggingLeft.value;
	return side.value === 'left' ? EDGE : viewport.value.width - BALL_SIZE - EDGE;
}

function loadStored(): void {
	const stored = editorState.config?.assistant?.ball;
	if (stored && (stored.side === 'left' || stored.side === 'right')) {
		side.value = stored.side;
		top.value = clamp(Number(stored.top) || 0, MIN_TOP, maxTop());
		return;
	}
	side.value = 'right';
	top.value = clamp(Math.round((viewport.value.height - BALL_SIZE) / 2), MIN_TOP, maxTop());
}

function savePosition(): void {
	const config = editorState.config;
	if (!config) return;
	config.assistant = {
		...config.assistant,
		ball: { side: side.value, top: top.value }
	};
	Editor.saveConfig!();
}

type PressState = {
	pointerId: number;
	startX: number;
	startY: number;
	startTop: number;
	startLeft: number;
	moved: boolean;
} | null;

let press: PressState = null;

function onPointerDown(event: PointerEvent): void {
	if (event.button !== 0) return;
	const element = event.currentTarget as HTMLElement;
	press = {
		pointerId: event.pointerId,
		startX: event.clientX,
		startY: event.clientY,
		startTop: top.value,
		startLeft: ballLeft(),
		moved: false
	};
	element.setPointerCapture(event.pointerId);
	window.addEventListener('pointermove', onPointerMove);
	window.addEventListener('pointerup', onPointerUp);
	window.addEventListener('pointercancel', onPointerUp);
	event.preventDefault();
	event.stopPropagation();
}

function onPointerMove(event: PointerEvent): void {
	const state = press;
	if (!state) return;
	const dx = event.clientX - state.startX;
	const dy = event.clientY - state.startY;
	if (!state.moved && Math.hypot(dx, dy) > 4) {
		state.moved = true;
		dragging.value = true;
	}
	if (!state.moved) return;
	top.value = clamp(state.startTop + dy, MIN_TOP, maxTop());
	draggingLeft.value = clamp(
		state.startLeft + dx,
		EDGE,
		Math.max(EDGE, viewport.value.width - BALL_SIZE - EDGE)
	);
}

function onPointerUp(): void {
	const state = press;
	press = null;
	window.removeEventListener('pointermove', onPointerMove);
	window.removeEventListener('pointerup', onPointerUp);
	window.removeEventListener('pointercancel', onPointerUp);
	dragging.value = false;
	if (!state) return;
	if (!state.moved) {
		draggingLeft.value = null;
		ui.openPanel();
		return;
	}
	side.value = (draggingLeft.value ?? ballLeft()) < viewport.value.width / 2 ? 'left' : 'right';
	draggingLeft.value = null;
	savePosition();
}

function onResize(): void {
	viewport.value = { width: window.innerWidth, height: window.innerHeight };
	top.value = clamp(top.value, MIN_TOP, maxTop());
}

watch(
	() => editorState.state,
	(state) => {
		if (state !== 'open') return;
		loadStored();
	}
);

onMounted(() => {
	if (editorState.state === 'open') loadStored();
	window.addEventListener('resize', onResize);
});

onBeforeUnmount(() => {
	window.removeEventListener('resize', onResize);
	window.removeEventListener('pointermove', onPointerMove);
	window.removeEventListener('pointerup', onPointerUp);
	window.removeEventListener('pointercancel', onPointerUp);
});
</script>

<style lang="scss">
#ai-assistant-ball {
	position: fixed;
	z-index: 40;
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 46px;
	height: 46px;
	padding: 0;
	border: var(--window-outline);
	border-radius: 50%;
	background-color: var(--window-background);
	box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
	color: var(--text-color);
	cursor: pointer;
	pointer-events: auto;
	user-select: none;
	-webkit-user-select: none;
	transition:
		left 120ms ease,
		background-color 120ms ease,
		box-shadow 120ms ease;
}

#ai-assistant-ball:hover {
	background-color: var(--tab-item-background-hover);
	box-shadow: 0 3px 14px rgba(0, 0, 0, 0.6);
}

#ai-assistant-ball:active {
	background-color: var(--tab-item-background-selected);
}

#ai-assistant-ball.dragging {
	cursor: grabbing;
	transition: none;
}

#ai-assistant-ball-label {
	font-family: var(--font-family-mono);
	font-size: 13px;
	font-weight: bold;
	line-height: 1;
	pointer-events: none;
}
</style>
