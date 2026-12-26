<template>
	<YMNumberBox
		ref="ym"
		:model-value="props.modelValue"
		:min="props.min"
		:max="props.max"
		:step="props.step"
		:decimals="props.decimals"
		:unit="props.unit"
		:disabled="props.disabled"
		:id="props.id"
		:label="props.label"
		@change="onChange"
		@focus="onFocus"
		@blur="onBlur"
	>
		<slot />
	</YMNumberBox>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { YMNumberBox } from '@open-yami/ui-kit';
import { NumberHistory, type HistoryInputElement } from '@open-yami/ui-kit';

import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';
interface Props {
	id?: string;
	modelValue?: number | string;
	min?: number | string;
	max?: number | string;
	step?: number | string;
	decimals?: number | string;
	unit?: string;
	disabled?: boolean;
	label?: string;
}

const props = withDefaults(defineProps<Props>(), {
	modelValue: 0,
	min: '0',
	max: '0',
	step: '1',
	decimals: 0,
	unit: '',
	disabled: false,
	label: ''
});

const emit = defineEmits<{
	'update:modelValue': [value: number];
	change: [value: number];
	focus: [event: FocusEvent];
	blur: [event: FocusEvent];
}>();

const ym = ref<{
	root: HTMLElement | null;
	input: HTMLInputElement | null;
	read(): number;
	write(value: unknown): void;
	enable(): void;
	disable(): void;
	getFocus(mode?: string): void;
	setDecimals(value: number): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
} | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);
const input = computed<HTMLInputElement | null>(() => ym.value?.input ?? null);

const read = (): number => ym.value?.read() ?? 0;
const write = (value: unknown): void => {
	ym.value?.write(value);
	emit('update:modelValue', ym.value?.read() ?? 0);
};
const enable = (): void => ym.value?.enable();
const disable = (): void => ym.value?.disable();
const getFocus = (mode?: string): void => ym.value?.getFocus(mode);
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

const onChange = (value: number): void => {
	emit('update:modelValue', value);
	emit('change', value);
};

const onFocus = (event: FocusEvent): void => emit('focus', event);

const onBlur = (event: FocusEvent): void => emit('blur', event);

const setDecimals = (value: number): void => ym.value?.setDecimals(value);

defineExpose({
	read,
	write,
	enable,
	disable,
	getFocus,
	setDecimals,
	on,
	inputEl: input,
	setRelatedVisible,
	root
});

onMounted(() => {
	const inputEl = input.value;
	if (!inputEl) return;
	(inputEl as HistoryInputElement).history = new NumberHistory(inputEl);
});
</script>
