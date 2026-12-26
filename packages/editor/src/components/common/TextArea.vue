<template>
	<YMTextArea
		ref="ym"
		:model-value="props.modelValue"
		:disabled="props.disabled"
		:id="props.id"
		:label="props.label"
		@input="onInput"
		@focus="onFocus"
		@blur="onBlur"
	/>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { YMTextArea, setElementCapabilities } from '@open-yami/ui-kit';
import { TextHistory, type HistoryTextAreaElement } from '@open-yami/ui-kit';
import { listenDraggingScrollbarEvent } from '@app/utils/element-utils';

interface TextAreaElement extends HTMLElement {
	input: HTMLTextAreaElement;
	read(): string;
	write(value: string): void;
	insert(value: string): void;
	enable(): void;
	disable(): void;
	getFocus(mode?: string): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
}

import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';
interface Props {
	id?: string;
	modelValue?: string;
	disabled?: boolean;
	label?: string;
}

const props = withDefaults(defineProps<Props>(), {
	modelValue: '',
	disabled: false,
	label: ''
});

const emit = defineEmits<{
	'update:modelValue': [value: string];
	input: [value: string];
	focus: [event: FocusEvent];
	blur: [event: FocusEvent];
}>();

const ym = ref<{
	root: HTMLElement | null;
	input: HTMLTextAreaElement | null;
	read(): string;
	write(value: string): void;
	insert(value: string): void;
	enable(): void;
	disable(): void;
	getFocus(mode?: string): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
} | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);

const read = (): string => ym.value?.read() ?? '';
const write = (value: string): void => {
	ym.value?.write(value);
	emit('update:modelValue', ym.value?.read() ?? '');
};
const insert = (value: string): void => ym.value?.insert(value);
const enable = (): void => ym.value?.enable();
const disable = (): void => ym.value?.disable();
const getFocus = (mode?: string): void => ym.value?.getFocus(mode);
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

const onInput = (value: string): void => {
	emit('update:modelValue', value);
	emit('input', value);
};

const onFocus = (event: FocusEvent): void => emit('focus', event);

const onBlur = (event: FocusEvent): void => emit('blur', event);

defineExpose({ read, write, insert, enable, disable, getFocus, on, setRelatedVisible, root });

onMounted(() => {
	const el = root.value as TextAreaElement | null;
	const input = ym.value?.input ?? null;
	if (!el || !input) return;
	(input as HistoryTextAreaElement).history = new TextHistory(input);
	listenDraggingScrollbarEvent(input);
	setElementCapabilities(el, { enable, disable, getFocus });
});
</script>
