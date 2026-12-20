<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
	attachDragAndDropHintApi,
	type DragAndDropHintApi,
	type DragAndDropHintCoords
} from './drag-and-drop-hint-api';

interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), { id: '' });

const root = ref<HTMLElement | null>(null);

let api: DragAndDropHintApi | null = null;

const ensureApi = (): DragAndDropHintApi | null => {
	if (api) return api;
	const el = root.value;
	if (!el) return null;
	api = attachDragAndDropHintApi(el);
	return api;
};

const measure = (item: HTMLElement): DragAndDropHintCoords =>
	ensureApi()?.measure(item) ?? { left: 0, top: 0, width: 0, height: 0 };
const moveUp = (): DragAndDropHintApi | undefined => ensureApi()?.moveUp();
const moveDown = (): DragAndDropHintApi | undefined => ensureApi()?.moveDown();
const set = (coords: DragAndDropHintCoords): void => ensureApi()?.set(coords);

defineExpose({
	measure,
	moveUp,
	moveDown,
	set,
	root,
	get api() {
		return ensureApi();
	}
});

onMounted(ensureApi);
</script>

<template>
	<div ref="root" class="drag-and-drop-hint" :id="props.id" />
</template>

<style module lang="scss">
:global(:where(.drag-and-drop-hint)) {
	display: block;
	position: absolute;
	pointer-events: none;
}

:global(:where(.drag-and-drop-hint.for-tab)),
:global(:where(.drag-and-drop-hint.for-list)) {
	background-color: var(--node-hint-background);
}

:global(:where(.drag-and-drop-hint.for-group)) {
	background-color: var(--ym-color-drop-group);
}
</style>
