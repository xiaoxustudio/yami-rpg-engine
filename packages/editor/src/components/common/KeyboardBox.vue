<template>
	<YMKeyboardBox ref="ym" :id="props.id" :label="props.label" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { YamiEvent } from '@app/types/editor-event';
import { YMKeyboardBox, setElementCapabilities } from '@open-yami/ui-kit';

interface KeyboardBoxElement extends HTMLElement {
	input: HTMLInputElement;
	read(): number;
	write(code: number): void;
	inputCode(code: number): void;
	enable(): void;
	disable(): void;
	getFocus(mode: string): HTMLInputElement | null;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
}

import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';
interface Props {
	id?: string;
	label?: string;
}

const props = withDefaults(defineProps<Props>(), { id: '', label: '' });

const emit = defineEmits<{
	input: [value: number];
	focus: [];
	blur: [];
}>();

const ym = ref<{
	root: HTMLElement | null;
	input: HTMLInputElement | null;
	read(): number;
	write(code: number): void;
	inputCode(code: number): void;
	enable(): void;
	disable(): void;
	getFocus(mode: string): HTMLInputElement | null;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
} | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);

const read = (): number => ym.value?.read() ?? 0;
const write = (code: number): void => ym.value?.write(code);
const inputCode = (code: number): void => ym.value?.inputCode(code);
const enable = (): void => ym.value?.enable();
const disable = (): void => ym.value?.disable();
const getFocus = (mode: string): HTMLInputElement | null => ym.value?.getFocus(mode) ?? null;
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

defineExpose({ read, write, inputCode, enable, disable, getFocus, on, setRelatedVisible, root });

onMounted(() => {
	const el = root.value as KeyboardBoxElement | null;
	if (!el) return;
	setElementCapabilities(el, {
		enable,
		disable,
		getFocus: (mode?: string) => getFocus(mode ?? '')
	});
	on('input', (event: YamiEvent) => emit('input', event.value));
	on('focus', () => emit('focus'));
	on('blur', () => emit('blur'));
});
</script>
