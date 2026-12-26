<template>
	<YMTreeList
		ref="ym"
		:id="props.id"
		:padded="props.padded"
		:render-node-extras-content="props.nodeExtras"
		:render-node-icon-content="props.nodeIconRenderer"
		:row-class-name="props.nodeClass"
	/>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { VNode } from 'vue';
import { YMTreeList, type TreeRowClassChange } from '@open-yami/ui-kit';
import { on } from '@app/utils/element-utils';
import { treeListOf, type TreeListElement } from '@app/components/tree-list.ts';

interface Props {
	id?: string;
	padded?: boolean;
	nodeExtras?: (item: unknown) => VNode | VNode[] | null;
	nodeIconRenderer?: (item: unknown) => VNode | VNode[] | null;
	nodeClass?: (item: unknown) => TreeRowClassChange;
}

const props = withDefaults(defineProps<Props>(), {
	padded: false
});

const emit = defineEmits<{
	select: [event: Event & { value?: unknown }];
	record: [event: Event & { value?: unknown }];
	popup: [event: Event & { value?: unknown }];
	open: [event: Event & { value?: unknown }];
	change: [event: Event & { value?: unknown }];
}>();

const ym = ref<{ $el: HTMLElement | null } | null>(null);
const root = computed<HTMLElement | null>(() => ym.value?.$el ?? null);
const list = shallowRef<TreeListElement | null>(null);

defineExpose({ root, list });

onMounted(() => {
	const el = root.value;
	if (!el) return;
	const tree = treeListOf(el);
	if (!tree) return;
	list.value = tree;
	on(tree, 'select', (event: Event & { value?: unknown }) => emit('select', event));
	on(tree, 'record', (event: Event & { value?: unknown }) => emit('record', event));
	on(tree, 'popup', (event: Event & { value?: unknown }) => emit('popup', event));
	on(tree, 'open', (event: Event & { value?: unknown }) => emit('open', event));
	on(tree, 'change', (event: Event & { value?: unknown }) => emit('change', event));
});
</script>
