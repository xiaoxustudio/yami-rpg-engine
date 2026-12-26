<template>
	<YMPageManager ref="ym" :id="props.id" @switch="onSwitch">
		<slot />
	</YMPageManager>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { YMPageManager } from '@open-yami/ui-kit';

interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), {});

const emit = defineEmits<{
	switch: [last: unknown, value: unknown];
}>();

const ym = ref<{
	root: HTMLElement | null;
	switch(value: unknown): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
} | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);

const switchover = (value: unknown): void => ym.value?.switch(value);

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

/**
 * 子组件 `switch` 事件的转发处理器（载荷为 `last` 与 `value`）。
 */
const onSwitch = (last: unknown, value: unknown): void => emit('switch', last, value);

defineExpose({ switch: switchover, on, root });
</script>
