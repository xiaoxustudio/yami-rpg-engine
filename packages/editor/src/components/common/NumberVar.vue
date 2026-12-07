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
				ref="varBoxRef"
				type="variable"
				filter="number"
				:model-value="state.varValue ?? defVar"
				@input="onVarValue"
			/>
		</template>
	</YMNumberVar>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { elementDataOf, YMNumberVar, setElementCapabilities } from '@yami/ui-kit';
import { defVar } from '@app/components/number-var';
import CustomBox from '@app/components/common/CustomBox.vue';
import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';

interface Props {
	id?: string;
	min?: number | string;
	max?: number | string;
	step?: number | string;
	decimals?: number | string;
	unit?: string;
	modelValue?: unknown;
}

const props = withDefaults(defineProps<Props>(), {
	min: '0',
	max: '0',
	step: '1',
	decimals: 0,
	unit: '',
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
const varBoxRef = ref<InstanceType<typeof CustomBox> | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);

const getChildRoot = (instance: { $el?: unknown; root?: unknown } | null): HTMLElement | null => {
	if (!instance) return null;
	if (instance.$el instanceof HTMLElement) return instance.$el;
	if (instance.root instanceof HTMLElement) return instance.root;
	return null;
};

const read = (): unknown => ym.value?.read();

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
		numBox: HTMLElement | null;
		varBox: (HTMLElement & { isPluginInput?: boolean }) | null;
	};
	if (!el) return;
	api.mode = el.classList.contains('variable') ? 'variable' : 'constant';
	setElementCapabilities(el, { enable, disable, getFocus });
	watch(
		() => root.value?.className,
		() => {
			const cls = root.value?.className ?? '';
			api.mode = cls.includes('variable') ? 'variable' : 'constant';
			elementDataOf<{ numBox: HTMLElement | null }>(el).numBox =
				(ym.value?.root?.querySelector('.number-box') as HTMLElement) ?? null;
			const varBoxData = elementDataOf<{
				varBox: (HTMLElement & { isPluginInput?: boolean }) | null;
			}>(el);
			varBoxData.varBox = getChildRoot(varBoxRef.value);
			if (varBoxData.varBox) varBoxData.varBox.isPluginInput = false;
			nextTick(() => {
				emit('update:modelValue', read());
			});
		}
	);
	watch(varBoxRef, (val) => {
		const varBoxData = elementDataOf<{
			varBox: (HTMLElement & { isPluginInput?: boolean }) | null;
		}>(el);
		varBoxData.varBox = getChildRoot(val);
		if (varBoxData.varBox) varBoxData.varBox.isPluginInput = false;
	});
	if (props.modelValue !== null && props.modelValue !== undefined) {
		write(props.modelValue);
	}
});
</script>
