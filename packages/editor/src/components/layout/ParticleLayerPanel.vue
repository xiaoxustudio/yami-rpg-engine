<template>
	<div class="page-frame" id="particle-layer" value="particle-layer">
		<TreeList
			id="particle-list"
			:ref="bind('list')"
			padded
			:node-extras="particleNodeExtras"
			:node-icon-renderer="particleNodeIcon"
		></TreeList>
	</div>
</template>

<script setup lang="ts">
import { defineComponent, h, onMounted, onUnmounted, ref, type VNode } from 'vue';
import TreeList from '@app/components/common/TreeList.vue';
import { treeListOf } from '@app/components/tree-list.ts';
import type { ExtrasListElement } from '@app/utils/tree-list-extras';
import { getLazyWindow } from '@app/tools/window-registry';
import { File } from '@app/file/file-system-core.ts';
import { setIconClip } from '@app/utils/icon-clip';

import { particleNodes as particleNodeTable } from '@app/composables/engine-nodes';
const { bind, dispose } = particleNodeTable.scoped();
onUnmounted(dispose);

const loadCluster = () => import('@app/tools/window-cluster');
const Particle = getLazyWindow('particle', () => loadCluster().then((m) => m.Particle));

interface LayerExtrasNode {
	hidden?: boolean;
	locked?: boolean;
}

const particleListOf = (): ExtrasListElement | null => {
	const element = particleNodeTable.pickHandle('list')?.element();
	return element ? (treeListOf(element) as ExtrasListElement | null) : null;
};

const onParticleVisibilityPointerdown = (item: LayerExtrasNode) => (event: PointerEvent) => {
	if (event.button !== 0) return;
	const list = particleListOf();
	if (!list) return;
	const { hidden } = item;
	item.hidden = !hidden;
	list.update();
	list.dispatchEvent(new Event('change', { bubbles: true }));
	Particle.requestRendering?.();
	Particle.history!.save({
		type: 'particle-layer-hidden',
		item: item,
		oldValue: hidden,
		newValue: !hidden
	});
};

const particleNodeExtras = (item: unknown): VNode[] => {
	const node = item as LayerExtrasNode;
	return [
		h(
			'span',
			{
				style: { right: '0' },
				class: ['visibility-icon', { 'node-icon-highlight': !!node.hidden }],
				onPointerdown: onParticleVisibilityPointerdown(node)
			},
			node.hidden ? '\uf070' : '\uf06e'
		)
	];
};

const ParticleImageIcon = defineComponent({
	name: 'ParticleImageIcon',
	props: {
		path: { type: String, required: true },
		hframes: { type: Number, default: 1 },
		vframes: { type: Number, default: 1 }
	},
	setup(props) {
		const icon = ref<HTMLElement | null>(null);
		onMounted(() => {
			if (icon.value) {
				setIconClip(icon.value, props.path, 0, 0, -props.hframes, -props.vframes);
			}
		});
		return () => h('span', { ref: icon, class: ['node-icon', 'icon-particle-image'] });
	}
});

const particleNodeIcon = (item: unknown): VNode[] => {
	const node = item as { image?: string; sprite?: { hframes: number; vframes: number } };
	const path = File.getPath?.(node.image ?? '');
	if (path) {
		return [
			h(ParticleImageIcon, {
				path,
				hframes: node.sprite?.hframes ?? 1,
				vframes: node.sprite?.vframes ?? 1
			})
		];
	}
	return [h('span', { class: 'node-icon' }, '\uf2dc')];
};
</script>
