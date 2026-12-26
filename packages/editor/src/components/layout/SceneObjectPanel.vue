<template>
	<div class="page-frame" id="scene-object" :ref="bind('objectPage')" value="scene-object">
		<div class="box" id="scene-list-head" :ref="bind('listHead')">
			<TextBox id="scene-searcher" :ref="bind('searcher')" name="search"></TextBox>
		</div>
		<TreeList
			id="scene-list"
			:ref="bind('list')"
			padded
			:node-extras="sceneNodeExtras"
			:node-class="sceneNodeClass"
			:node-icon-renderer="sceneNodeIcon"
			@select="onSceneListSelect"
			@record="onSceneListRecord"
			@popup="onSceneListPopup"
			@open="onSceneListOpen"
			@change="onSceneListChange"
		></TreeList>
	</div>
</template>

<script setup lang="ts">
import { h, onMounted, onUnmounted, type VNode } from 'vue';
import TextBox from '@app/components/common/TextBox.vue';
import { sceneNodes } from '@app/composables/scene-nodes';
import TreeList from '@app/components/common/TreeList.vue';
import { treeListOf } from '@app/components/tree-list.ts';
import { getListConfig } from '@open-yami/ui-kit';
import { objectDragRef, writeObjectDrag } from '@app/services/ai/object-drag.ts';
import {
	callSetRecursiveStates,
	callUpdateFolderState,
	type ExtrasListElement
} from '@app/utils/tree-list-extras';
import { getLazyWindow } from '@app/tools/window-registry';
import { getSceneStore } from '@app/stores/scene';
import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { encodeURL } from '@app/utils/css';

const { bind, dispose } = sceneNodes.scoped();
onUnmounted(dispose);

const loadCluster = () => import('@app/tools/window-cluster');
const Scene = getLazyWindow('scene', () => loadCluster().then((m) => m.Scene));

interface SceneExtrasNode {
	class?: string;
	enabled?: boolean;
	conditions?: unknown[];
	events?: unknown[];
	scripts?: unknown[];
	hidden?: boolean;
	locked?: boolean;
	parent?: SceneExtrasNode;
	teamId?: string;
	color?: string;
	red?: number;
	green?: number;
	blue?: number;
	image?: string;
}

interface SceneDragNode {
	name?: string;
	class?: string;
	presetId?: string;
	parent?: SceneDragNode | null;
}

const sceneListOf = (): ExtrasListElement | null => {
	const element = sceneNodes.pickHandle('list')?.element();
	return element ? (treeListOf(element) as ExtrasListElement | null) : null;
};

const sceneNodeClass = (item: unknown) => {
	const node = item as SceneExtrasNode;
	const add: string[] = [];
	const remove: string[] = [];
	if (node.class !== 'folder') {
		add.push('reference');
	} else {
		remove.push('reference');
	}
	if (node === getSceneStore().tilemap) {
		add.push('highlight');
	}
	if (node.conditions instanceof Array) {
		const condition = node.enabled
			? node.conditions.length !== 0
				? 'conditional'
				: 'none'
			: 'absent';
		if (condition === 'absent') {
			add.push('weak');
		} else {
			remove.push('weak');
		}
	}
	return { add, remove };
};

const onSceneVisibilityPointerdown = (item: SceneExtrasNode) => (event: PointerEvent) => {
	if (event.button !== 0) return;
	const list = sceneListOf();
	if (!list?.canSwitchState?.(item) || !list.setRecursiveStates) return;
	const { hidden } = item;
	const backups = callSetRecursiveStates(list, item, 'hidden', !hidden);
	callUpdateFolderState(list, item.parent, 'hidden');
	list.update();
	list.dispatchEvent(new Event('change', { bubbles: true }));
	Scene.requestRendering?.();
	Scene.history.save({
		type: 'scene-object-hidden',
		item: item,
		oldValues: backups,
		newValue: !hidden
	});
};

const onSceneLockPointerdown = (item: SceneExtrasNode) => (event: PointerEvent) => {
	if (event.button !== 0) return;
	const list = sceneListOf();
	if (!list?.canSwitchState?.(item) || !list.setRecursiveStates) return;
	const { locked } = item;
	const backups = callSetRecursiveStates(list, item, 'locked', !locked);
	list.updateFolderState!(item.parent, 'hidden');
	list.update();
	list.dispatchEvent(new Event('change', { bubbles: true }));
	Scene.history.save({
		type: 'scene-object-locked',
		item: item,
		oldValues: backups,
		newValue: !locked
	});
};

const sceneNodeExtras = (item: unknown): VNode[] => {
	const node = item as SceneExtrasNode;
	const nodes: VNode[] = [];
	if (node.conditions instanceof Array) {
		const condition = node.enabled
			? node.conditions.length !== 0
				? 'conditional'
				: 'none'
			: 'absent';
		if (condition !== 'none') {
			nodes.push(
				h(
					'span',
					{ class: ['node-icon', 'icon-conditional'] },
					condition === 'conditional' ? '?' : '!'
				)
			);
		}
	}
	if (node.events instanceof Array && node.events.length !== 0) {
		nodes.push(h('span', { class: ['node-icon', 'icon-eventEnabled'] }, 'E'));
	}
	if (node.scripts instanceof Array && node.scripts.length !== 0) {
		nodes.push(h('span', { class: ['node-icon', 'icon-scriptEnabled'] }, '\uf121'));
	}
	nodes.push(
		h(
			'span',
			{
				class: ['visibility-icon', { 'node-icon-highlight': !!node.hidden }],
				onPointerdown: onSceneVisibilityPointerdown(node)
			},
			node.hidden ? '\uf070' : '\uf06e'
		)
	);
	nodes.push(
		h(
			'span',
			{
				class: ['lock-icon', { 'node-icon-highlight': !!node.locked }],
				onPointerdown: onSceneLockPointerdown(node)
			},
			node.locked ? '\uf023' : '\uf09c'
		)
	);
	return nodes;
};

const sceneNodeIcon = (item: unknown): VNode[] => {
	const node = item as SceneExtrasNode;
	switch (node.class) {
		case 'folder':
			return [h('span', { class: ['node-icon', 'icon-folder'] })];
		case 'actor': {
			const team = Data.teams?.map?.[node.teamId ?? ''];
			const hex = team ? team.color : 'ffffffff';
			const r = parseInt(hex.slice(0, 2), 16);
			const g = parseInt(hex.slice(2, 4), 16);
			const b = parseInt(hex.slice(4, 6), 16);
			const a = parseInt(hex.slice(6, 8), 16) / 255;
			return [
				h(
					'span',
					{ class: 'node-icon', style: { color: `rgba(${r}, ${g}, ${b}, ${a})` } },
					'\uf2c0'
				)
			];
		}
		case 'region': {
			const hex = node.color ?? '';
			const r = parseInt(hex.slice(0, 2), 16);
			const g = parseInt(hex.slice(2, 4), 16);
			const b = parseInt(hex.slice(4, 6), 16);
			const a = parseInt(hex.slice(6, 8), 16) / 255;
			return [
				h('span', {
					class: ['node-icon', 'icon-scene-region'],
					style: { backgroundColor: `rgba(${r}, ${g}, ${b}, ${a})` }
				})
			];
		}
		case 'light':
			return [
				h(
					'span',
					{
						class: 'node-icon',
						style: { color: `rgba(${node.red}, ${node.green}, ${node.blue})` }
					},
					'\uf006'
				)
			];
		case 'animation':
			return [h('span', { class: 'node-icon' }, '\uf110')];
		case 'particle':
			return [h('span', { class: 'node-icon' }, '\uf2dc')];
		case 'parallax': {
			const path = File.getPath?.(node.image ?? '');
			if (path) {
				return [
					h('span', {
						class: ['node-icon', 'icon-scene-parallax'],
						style: { backgroundImage: encodeURL(File.route!(path)) }
					})
				];
			}
			return [h('span', { class: 'node-icon' }, '\uf1c5')];
		}
		case 'tilemap':
			return [h('span', { class: 'node-icon' }, '\uf00a')];
		default:
			return [h('span', { class: ['node-icon', 'icon-file'] })];
	}
};

const onSceneListSelect = (event: Event & { value?: unknown }) => {
	Scene?.listSelect?.(event);
};
const onSceneListRecord = (event: Event & { value?: unknown }) => {
	Scene?.listRecord?.(event);
};
const onSceneListPopup = (event: Event & { value?: unknown }) => {
	Scene?.listPopup?.(event);
};
const onSceneListOpen = (event: Event & { value?: unknown }) => {
	Scene?.listOpen?.(event);
};
const onSceneListChange = (event: Event) => {
	Scene?.listChange?.(event);
};

const bindObjectDrag = (): boolean => {
	const element = sceneNodes.pickHandle('list')?.element();
	if (!element) return false;
	const list = treeListOf(element);
	if (!list) return false;
	getListConfig(list).onDragStart = (event: DragEvent, item: unknown) => {
		const meta = Scene.meta;
		if (!meta || !item) return;
		const node = item as SceneDragNode;
		const objectPath: string[] = [];
		let parent = node.parent ?? null;
		while (parent) {
			if (typeof parent.name === 'string' && parent.name) objectPath.unshift(parent.name);
			parent = parent.parent ?? null;
		}
		if (typeof node.name === 'string' && node.name) objectPath.push(node.name);
		writeObjectDrag(event, [
			objectDragRef({
				assetType: 'scene',
				assetId: meta.guid,
				assetPath: meta.path,
				kind: 'scene-object',
				id: node.presetId || node.name || node.class || 'object',
				name: node.name || node.class || '对象',
				className: node.class,
				objectPath,
				summary: ['场景对象', node.class, objectPath.join(' / ')]
					.filter(Boolean)
					.join(' · ')
			})
		]);
	};
	return true;
};

onMounted(() => {
	bindObjectDrag();
});
</script>
