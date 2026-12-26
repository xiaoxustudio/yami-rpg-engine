<template>
	<YMSliderBox
		ref="ym"
		:model-value="props.modelValue"
		:min="props.min"
		:max="props.max"
		:step="props.step"
		:hotkey="props.hotkey"
		:active-wheel="props.activeWheel"
		:disabled="isDisabled"
		:id="props.id"
		:label="props.label"
		@input="onInput"
		@pointerdown="focusInput"
	/>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { YMSliderBox, elementDataOf } from '@open-yami/ui-kit';
import { addClass, removeClass, hideChildNodes, showChildNodes } from '@app/utils/element-utils';

interface Props {
	id?: string;
	modelValue?: number | string;
	min?: number | string;
	max?: number | string;
	step?: number | string;
	hotkey?: string;
	activeWheel?: boolean;
	disabled?: boolean;
	label?: string;
}

const props = withDefaults(defineProps<Props>(), {
	modelValue: 0,
	min: '0',
	max: '0',
	step: '1',
	hotkey: '',
	activeWheel: false,
	disabled: false,
	label: ''
});

const emit = defineEmits<{
	'update:modelValue': [value: number];
	input: [value: number];
	focus: [event: FocusEvent];
	blur: [event: FocusEvent];
}>();

const isDisabled = ref(props.disabled);

const ym = ref<{
	root: HTMLElement | null;
	bar: HTMLElement | null;
	filler: HTMLElement | null;
	input: HTMLInputElement | null;
	read(): number;
	write(value: number | string): void;
	updateFiller(): void;
} | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const input = computed<HTMLInputElement | null>(() => ym.value?.input ?? null);

const write = (value: number | string): void => {
	ym.value?.write(value);
	emit('update:modelValue', ym.value?.read() ?? 0);
};

const read = (): number => ym.value?.read() ?? 0;

const updateFiller = (): void => ym.value?.updateFiller();

const focusInput = (): void => {
	input.value?.focus();
};

const onInputFocus = (event: FocusEvent): void => {
	emit('focus', event);
	root.value?.dispatchEvent(new FocusEvent('focus'));
};

const onInputBlur = (event: FocusEvent): void => {
	emit('blur', event);
	root.value?.dispatchEvent(new FocusEvent('blur'));
};

let sliderInput: HTMLInputElement | null = null;

const enable = (): void => {
	const el = root.value;
	if (el && isDisabled.value) {
		isDisabled.value = false;
		removeClass(el, 'disabled');
		showChildNodes(el);
	}
};

const disable = (): void => {
	const el = root.value;
	if (el && !isDisabled.value) {
		isDisabled.value = true;
		addClass(el, 'disabled');
		hideChildNodes(el);
	}
};

const synchronize = (target: { root?: HTMLElement | null } | null): void => {
	const el = root.value;
	const syncTarget = target?.root ?? null;
	if (!el || !(syncTarget instanceof HTMLElement)) return;
	elementDataOf<{ synchronizer?: HTMLElement | null }>(el).synchronizer = syncTarget;
};

const onInput = (value: number): void => {
	emit('update:modelValue', value);
	emit('input', value);
};

defineExpose({ read, write, enable, disable, updateFiller, synchronize, root, input });

watch(
	() => props.disabled,
	(val) => (val ? disable() : enable())
);

onMounted(() => {
	sliderInput = input.value;
	sliderInput?.addEventListener('focus', onInputFocus);
	sliderInput?.addEventListener('blur', onInputBlur);
	if (props.disabled) disable();
});

onBeforeUnmount(() => {
	sliderInput?.removeEventListener('focus', onInputFocus);
	sliderInput?.removeEventListener('blur', onInputBlur);
	sliderInput = null;
});
</script>
