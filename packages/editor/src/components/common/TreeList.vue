<template>
	<YMTreeList
		ref="ym"
		:id="props.id"
		:padded="props.padded"
		:render-node-extras="renderNodeExtras"
		:render-node-icon="props.nodeIconRenderer ? renderNodeIcon : undefined"
	/>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { Fragment, h, render, type VNode } from 'vue';
import { YMTreeList } from '@yami/ui-kit';
import { on } from '@app/utils/element-utils';
import { treeListOf, type TreeListElement } from '@app/components/tree-list.ts';

interface Props {
	id?: string;
	padded?: boolean;
	nodeExtras?: (item: unknown, container: HTMLElement) => VNode | VNode[] | null;
	nodeIconRenderer?: (item: unknown, container: HTMLElement) => VNode | VNode[] | null;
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

const renderNodeExtras = (item: unknown, container: HTMLElement): void => {
	try {
		const vnodes = props.nodeExtras?.(item, container);
		render(vnodes ? h(Fragment as never, vnodes) : null, container);
	} catch (error) {
		console.error('[tree-extras] renderNodeExtras failed:', error);
	}
};

const renderNodeIcon = (item: unknown, container: HTMLElement): void => {
	try {
		const vnodes = props.nodeIconRenderer?.(item, container);
		render(vnodes ? h(Fragment as never, vnodes) : null, container);
	} catch (error) {
		console.error('[tree-icon] renderNodeIcon failed:', error);
	}
};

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
