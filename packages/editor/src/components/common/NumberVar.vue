<template>
	<YMNumberVar
		ref="ym"
		:min="props.min"
		:max="props.max"
		:step="props.step"
		:decimals="props.decimals"
		:unit="props.unit"
		:model-value="props.modelValue"
		@update:model-value="onValue"
		:id="props.id"
	>
		<template #variable>
			<CustomBox
				type="variable"
				filter="number"
				:is-plugin-input="props.isPluginInput"
				:model-value="state.varValue ?? defaultVar"
				@input="onVarValue"
			/>
		</template>
	</YMNumberVar>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { YMNumberVar, setElementCapabilities } from '@yami/ui-kit';
import { defVar, defVarForPlugin } from '@app/components/number-var';
import CustomBox from '@app/components/common/CustomBox.vue';
import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';

interface Props {
	id?: string;
	min?: number | string;
	max?: number | string;
	step?: number | string;
	decimals?: number | string;
	unit?: string;
	isPluginInput?: boolean;
	modelValue?: unknown;
}

const props = withDefaults(defineProps<Props>(), {
	min: '0',
	max: '0',
	step: '1',
	decimals: 0,
	unit: '',
	isPluginInput: false,
	modelValue: null as never
});

const emit = defineEmits<{
	'update:modelValue': [value: unknown];
}>();

const state = reactive<{ varValue: unknown }>({
	varValue: null
});

const ym = ref<{
	root: HTMLElement | null;
	numBoxRoot?: HTMLElement | null;
	read(): unknown;
	write(value: unknown): void;
	switch(mode?: string): void;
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

const defaultVar = computed(() => (props.isPluginInput ? defVarForPlugin : defVar));

const read = (): unknown => {
	if (root.value?.classList.contains('variable')) {
		return state.varValue ?? defaultVar.value;
	}
	return ym.value?.read();
};

const write = (value: unknown): void => {
	ym.value?.write(value);
	if (typeof value === 'object' && value !== null) {
		state.varValue = value;
	} else {
		state.varValue = null;
	}
};

const switchMode = (target?: string): void => ym.value?.switch(target);

const enable = (): void => ym.value?.enable();
const disable = (): void => ym.value?.disable();
const getFocus = (mode?: string): void => ym.value?.getFocus(mode);
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

const onValue = (value: unknown): void => {
	emit('update:modelValue', value);
};

const onVarValue = (value: unknown): void => {
	state.varValue = value;
	emit('update:modelValue', value);
};

defineExpose({
	read,
	write,
	switch: switchMode,
	enable,
	disable,
	getFocus,
	on,
	setRelatedVisible,
	root
});

const api = {
	mode: 'constant',
	read,
	write,
	switch: switchMode,
	enable,
	disable,
	getFocus,
	on
};

watch(
	() => props.modelValue,
	(val) => write(val)
);

onMounted(() => {
	const el = root.value as HTMLElement & {
		read(): unknown;
		write(value: unknown): void;
		switch(mode?: string): void;
		enable(): void;
		disable(): void;
		getFocus(mode?: string): void;
		on(
			type: string,
			listener: (event: Event) => void,
			options?: boolean | AddEventListenerOptions
		): void;
		mode: string;
	};
	if (!el) return;
	api.mode = el.classList.contains('variable') ? 'variable' : 'constant';
	setElementCapabilities(el, { enable, disable, getFocus });
	watch(
		() => root.value?.className,
		() => {
			const cls = root.value?.className ?? '';
			api.mode = cls.includes('variable') ? 'variable' : 'constant';
			nextTick(() => {
				emit('update:modelValue', read());
			});
		}
	);
	if (props.modelValue !== null && props.modelValue !== undefined) {
		write(props.modelValue);
	}
});
</script>
