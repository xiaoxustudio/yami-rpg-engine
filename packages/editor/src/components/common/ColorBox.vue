<template>
	<YMColorBox
		ref="ym"
		:model-value="props.modelValue"
		:disabled="props.disabled"
		:popup="false"
		:id="props.id"
		:label="props.label"
		@open="openColor"
		@input="onYmInput"
	/>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { YMColorBox, setElementCapabilities } from '@open-yami/ui-kit';
import { Color } from '@app/tools/color-picker-window';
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
}>();

const ym = ref<{
	root: HTMLElement | null;
	read(): string;
	write(color: string): void;
	enable(): void;
	disable(): void;
} | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);

const read = (): string => ym.value?.read() ?? '';
const write = (color: string): void => ym.value?.write(color);
const onYmInput = (color: string): void => {
	emit('update:modelValue', color);
	emit('input', color);
};
const input = (color: string): void => {
	const last = read();
	if (last !== color) {
		write(color);
		emit('update:modelValue', color);
		emit('input', color);
	}
};
const enable = (): void => ym.value?.enable();
const disable = (): void => ym.value?.disable();
const colorTarget = { read, input };

const openColor = (): void => {
	if (props.disabled) return;
	Color.open(colorTarget);
};

defineExpose({ read, write, input, enable, disable, setRelatedVisible, root });

onMounted(() => {
	const el = root.value;
	if (el) setElementCapabilities(el, { enable, disable });
});
</script>
