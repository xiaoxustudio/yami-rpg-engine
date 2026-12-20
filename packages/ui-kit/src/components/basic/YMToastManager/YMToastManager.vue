<script setup lang="ts">
import { ref } from 'vue';

interface ToastEntry {
	id: number;
	message: string;
	type: string;
	shown: boolean;
	leaving: boolean;
}

const root = ref<HTMLElement | null>(null);
const items = ref<ToastEntry[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let sequence = 0;

const remove = (id: number): void => {
	items.value = items.value.filter((item) => item.id !== id);
};

const startLeave = (id: number): void => {
	const item = items.value.find((entry) => entry.id === id);
	if (!item || item.leaving) return;
	const timer = timers.get(id);
	if (timer !== undefined) clearTimeout(timer);
	timers.delete(id);
	item.shown = false;
	item.leaving = true;
	const leaveTimer = setTimeout(() => {
		timers.delete(id);
		remove(id);
	}, 200);
	timers.set(id, leaveTimer);
};

const show = (message: string, type: string = 'info', duration: number = 4000): number => {
	const id = ++sequence;
	const entry: ToastEntry = {
		id,
		message,
		type,
		shown: false,
		leaving: false
	};
	items.value.push(entry);
	requestAnimationFrame(() => {
		const item = items.value.find((value) => value.id === id);
		if (item) item.shown = true;
	});
	if (duration > 0) {
		const timer = setTimeout(() => {
			startLeave(id);
		}, duration);
		timers.set(id, timer);
	}
	return id;
};

const dismiss = (id: number | null | undefined): void => {
	if (typeof id !== 'number') return;
	startLeave(id);
};

defineExpose({ show, dismiss, root });
</script>

<template>
	<div ref="root" class="toast-manager" :class="$style.manager" role="status" aria-live="polite">
		<div
			v-for="item in items"
			:key="item.id"
			class="toast"
			:class="[
				`toast-${item.type}`,
				{ 'toast-show': item.shown, 'toast-hide': item.leaving }
			]"
		>
			<span class="toast-text">{{ item.message }}</span>
			<span class="toast-close" @click="dismiss(item.id)">&#x00d7;</span>
		</div>
	</div>
</template>

<style module lang="scss">
:global(:where(.toast-manager)) {
	position: fixed;
	right: var(--ym-space-4);
	bottom: var(--ym-space-4);
	z-index: 9999;
	display: flex;
	flex-direction: column;
	gap: var(--ym-space-2);
	pointer-events: none;
}

:global(:where(.toast-manager > .toast)) {
	pointer-events: auto;
	min-width: 200px;
	padding: var(--ym-space-2) var(--ym-space-3);
	background-color: var(--ym-color-popup-bg);
	border: 1px solid var(--ym-color-border);
	border-radius: var(--ym-radius-sm);
	color: var(--ym-color-text);
	font-family: var(--ym-font-sans);
	font-size: var(--ym-font-size-sm);
	box-shadow: var(--ym-shadow-popup);
	opacity: 0;
	transform: translateY(8px);
	transition:
		opacity 0.2s ease,
		transform 0.2s ease;
}

:global(:where(.toast-manager > .toast-show)) {
	opacity: 1;
	transform: none;
}

:global(:where(.toast-manager > .toast-hide)) {
	opacity: 0;
	transform: translateY(8px);
}

:global(:where(.toast-manager > .toast-text)) {
	display: inline-block;
}

:global(:where(.toast-manager > .toast-close)) {
	float: right;
	margin-left: var(--ym-space-2);
	cursor: pointer;
	opacity: 0.6;
}

:global(:where(.toast-manager > .toast-close:hover)) {
	opacity: 1;
}

:global(:where(.toast-manager > .toast-error)) {
	border-color: var(--ym-color-danger);
}

:global(:where(.toast-manager > .toast-success)) {
	border-color: var(--ym-color-primary);
}
</style>
