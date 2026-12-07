<template>
	<YMCheckBox
		ref="ym"
		:model-value="state.dataValue"
		:disabled="isDisabled"
		:standard="isStandard"
		:large="props.large"
		:id="props.id"
		@update:model-value="input"
	>
		<slot />
	</YMCheckBox>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, useAttrs, watch } from 'vue';
import type { YamiEvent } from '@app/types/editor-event';
import { YMCheckBox, setElementCapabilities } from '@yami/ui-kit';
import {
	on as onElement,
	enable as enableElement,
	disable as disableElement,
	dispatchChangeEvent
} from '@app/utils/element-utils';

interface CheckBoxElement extends HTMLElement {
	read(): boolean;
	write(value: boolean): void;
	input(value: boolean): void;
	enable(): void;
	disable(): void;
	relate(elements: unknown[]): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
	dataValue: boolean;
	relations: unknown[];
}

import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';
interface Props {
	id?: string;
	standard?: boolean;
	large?: boolean;
	disabled?: boolean;
	modelValue?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
	standard: false,
	large: false,
	disabled: false,
	modelValue: false
});

const emit = defineEmits<{
	'update:modelValue': [value: boolean];
	write: [value: boolean];
	input: [value: boolean];
	change: [value: boolean];
}>();

const state = reactive({
	dataValue: false,
	relations: [] as unknown[],
	writeEventEnabled: false,
	inputEventEnabled: false
});

const isDisabled = ref(props.disabled);
const ym = ref<{ root: HTMLElement | null } | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);

const attrs = useAttrs();
const isStandard = computed(
	() => props.standard || (typeof attrs.class === 'string' && /\bstandard\b/.test(attrs.class))
);

const read = (): boolean => state.dataValue;

const write = (value: boolean): void => {
	const el = root.value;
	if (!el) return;
	state.dataValue = !!value;
	if (!isDisabled.value) {
		toggleRelatedElements();
	}
	if (state.writeEventEnabled) {
		const writeEvent = new Event('write') as YamiEvent;
		writeEvent.value = state.dataValue;
		el.dispatchEvent(writeEvent);
	}
};

const input = (value: boolean): void => {
	const el = root.value;
	if (!el) return;
	if (state.dataValue !== value) {
		write(value);
		emit('update:modelValue', value);
		emit('input', value);
		if (state.inputEventEnabled) {
			const inputEvent = new Event('input', {
				bubbles: true
			});
			(inputEvent as YamiEvent).value = state.dataValue;
			el.dispatchEvent(inputEvent);
		}
		dispatchChangeEvent(el);
	}
};

const enable = (): void => {
	if (isDisabled.value) {
		isDisabled.value = false;
		toggleRelatedElements();
	}
};

const disable = (): void => {
	if (!isDisabled.value) {
		isDisabled.value = true;
		toggleRelatedElements();
	}
};

const relate = (elements: unknown[]): void => {
	state.relations = elements;
};

const toggleRelatedElements = (): void => {
	if (!isDisabled.value && state.dataValue) {
		for (const element of state.relations) {
			const extended = element as HTMLElement & {
				enable?: () => void;
				disable?: () => void;
			};
			if (typeof extended.enable === 'function') {
				extended.enable();
			} else {
				enableElement(element as HTMLElement);
			}
		}
	} else {
		for (const element of state.relations) {
			const extended = element as HTMLElement & {
				enable?: () => void;
				disable?: () => void;
			};
			if (typeof extended.disable === 'function') {
				extended.disable();
			} else {
				disableElement(element as HTMLElement);
			}
		}
	}
};

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => {
	const el = root.value;
	if (!el) return;
	el.addEventListener(type, listener as EventListener, options);
	switch (type) {
		case 'write':
			state.writeEventEnabled = true;
			break;
		case 'input':
			state.inputEventEnabled = true;
			break;
	}
};

defineExpose({ read, write, input, enable, disable, relate, on, setRelatedVisible, root });

watch(
	() => props.modelValue,
	(val) => write(val)
);
watch(
	() => props.disabled,
	(val) => (val ? disable() : enable())
);

onMounted(() => {
	const el = root.value as CheckBoxElement | null;
	if (!el) return;
	setElementCapabilities(el, { enable, disable });
	Object.defineProperty(el, 'dataValue', {
		configurable: true,
		get: () => state.dataValue,
		set: (value: boolean) => {
			state.dataValue = !!value;
		}
	});
	Object.defineProperty(el, 'relations', {
		get: () => state.relations,
		set: (value: unknown[]) => {
			state.relations = value;
		}
	});
	onElement(el, 'input', (e: YamiEvent) => {
		emit('input', e.value);
		emit('update:modelValue', e.value);
	});
	onElement(el, 'write', (e: YamiEvent) => emit('write', e.value));
	onElement(el, 'change', () => emit('change', read()));
	if (props.modelValue) write(true);
	if (props.disabled) disable();
});
</script>
