<template>
	<div class="page-frame" id="ui-element" :ref="bind('elementPage')" value="ui-element">
		<div class="box" id="ui-list-head" :ref="bind('listHead')">
			<TextBox id="ui-searcher" :ref="bind('searcher')" name="search"></TextBox>
		</div>
		<TreeList
			id="ui-list"
			ref="listEl"
			padded
			:node-extras="uiNodeExtras"
			:node-class="uiNodeClass"
			:node-icon-renderer="uiNodeIcon"
			@select="onUiListSelect"
			@record="onUiListRecord"
			@popup="onUiListPopup"
			@open="onUiListOpen"
			@change="onUiListChange"
		></TreeList>
	</div>
</template>

<script setup lang="ts">
import { h, onMounted, onUnmounted, ref, type VNode } from 'vue';
import { clearUiNode, setUiNode, uiNodes } from '@app/composables/ui-nodes';
import { UIEngine } from '@app/engine/ui/ui-engine.ts';
import TextBox from '@app/components/common/TextBox.vue';
import TreeList from '@app/components/common/TreeList.vue';
import { getLazyWindow } from '@app/tools/window-registry';
import { rebindUiList } from '@app/engine/ui/ui-initialize.ts';
import { updateListHead } from '@app/engine/ui/ui-list.ts';
import { Data } from '@app/data/data-object.ts';
import { callSetRecursiveStates, type ExtrasListElement } from '@app/utils/tree-list-extras';

const UI = getLazyWindow('ui', () => import('@app/engine/ui/ui-singleton.ts').then((m) => m.UI));
const listEl = ref<InstanceType<typeof TreeList> | null>(null);
const uiListOf = (): ExtrasListElement | null =>
	(listEl.value?.list as ExtrasListElement | null | undefined) ?? null;

interface UiExtrasNode {
	class?: string;
	enabled?: boolean;
	hidden?: boolean;
	locked?: boolean;
	instance?: UiExtrasNode;
	events?: unknown[];
	scripts?: unknown[];
	conditions?: unknown[];
	prefabId?: string;
	presetId?: string;
}

const onUiVisibilityPointerdown = (item: UiExtrasNode) => (event: PointerEvent) => {
	if (event.button !== 0) return;
	const list = uiListOf();
	if (!list) return;
	const { instance, hidden } = item;
	const backups1 = callSetRecursiveStates(list, item, 'hidden', !hidden);
	const backups2 = callSetRecursiveStates(list, instance, 'visible', hidden);
	const length = Math.max(backups1.length, backups2.length);
	for (let i = 0; i < length; i++) {
		if (backups1[i] === backups2[i]) {
			throw new Error('Failed to switch hidden state');
		}
	}
	list.update();
	list.dispatchEvent(new Event('change', { bubbles: true }));
	UIEngine.requestRendering!.call(UI);
	UI.history!.save({
		type: 'ui-object-hidden',
		item: item,
		oldValues1: backups1,
		oldValues2: backups2,
		newValue: !hidden
	});
};

const onUiLockPointerdown = (item: UiExtrasNode) => (event: PointerEvent) => {
	if (event.button !== 0) return;
	const list = uiListOf();
	if (!list) return;
	const { locked } = item;
	const backups = callSetRecursiveStates(list, item, 'locked', !locked);
	list.update();
	list.dispatchEvent(new Event('change', { bubbles: true }));
	UI.history!.save({
		type: 'ui-object-locked',
		item: item,
		oldValues: backups,
		newValue: !locked
	});
};

const uiNodeClass = (item: unknown) => {
	const node = item as UiExtrasNode;
	const add: string[] = [];
	const remove: string[] = [];
	if (node.class !== 'folder') {
		add.push('reference');
	} else {
		remove.push('reference');
	}
	if (node.enabled) {
		remove.push('weak');
	} else {
		add.push('weak');
	}
	return { add, remove };
};

const uiNodeExtras = (item: unknown): VNode[] => {
	const node = item as UiExtrasNode;
	const nodes: VNode[] = [];
	if (!node.enabled) {
		nodes.push(h('span', { class: ['node-icon', 'icon-conditional'] }, '!'));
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
				onPointerdown: onUiVisibilityPointerdown(node)
			},
			node.hidden ? '\uf070' : '\uf06e'
		)
	);
	nodes.push(
		h(
			'span',
			{
				class: ['lock-icon', { 'node-icon-highlight': !!node.locked }],
				onPointerdown: onUiLockPointerdown(node)
			},
			node.locked ? '\uf023' : '\uf09c'
		)
	);
	return nodes;
};

const uiNodeIcon = (item: unknown): VNode[] => {
	const node = item as UiExtrasNode;
	const classes = {
		image: 'icon-ui-image',
		text: 'icon-ui-text',
		textbox: 'icon-ui-textbox',
		dialogbox: 'icon-ui-dialogbox',
		progressbar: 'icon-ui-progressbar',
		button: 'icon-ui-button',
		animation: 'icon-ui-animation',
		video: 'icon-ui-video',
		window: 'icon-ui-window',
		container: 'icon-ui-container',
		reference: 'icon-ui-reference'
	} as Record<string, string>;
	let iconClass: string;
	if (node.class === 'reference') {
		const preset = Data.uiPresets?.[node.prefabId ?? ''];
		const presetClass = classes[preset?.data?.class ?? ''];
		iconClass =
			presetClass && presetClass !== 'icon-ui-reference' ? presetClass : 'icon-ui-reference';
	} else {
		iconClass = classes[node.class ?? ''] ?? 'icon-ui-reference';
	}
	const iconClasses = [iconClass];
	if (node.class === 'reference' && iconClass !== 'icon-ui-reference') {
		iconClasses.push('icon-ui-reference-active');
	}
	if (UI.hasPrefab?.(node)) {
		iconClasses.push('icon-ui-set-as-prefab');
	}
	return [h('span', { class: ['node-icon', iconClasses] })];
};

const onUiListSelect = (event: Event) => {
	UI?.listSelect?.(event);
};
const onUiListRecord = (event: Event) => {
	UI?.listRecord?.(event);
};
const onUiListPopup = (event: Event) => {
	UI?.listPopup?.(event);
};
const onUiListOpen = (event: Event) => {
	UI?.listOpen?.(event);
};
const onUiListChange = (event: Event) => {
	UI?.listChange?.(event);
};
const { bind, dispose } = uiNodes.scoped();

let pageObserver: ResizeObserver | null = null;

onMounted(() => {
	setUiNode('list', listEl.value?.root ?? null);
	// UI 页是懒挂载的：引擎初始化可能早于本组件，列表句柄要在挂载后补一次绑定
	rebindUiList.call(UI);
	// 切页/Teleport 可能让列表晚一帧才可读，再补一帧
	requestAnimationFrame(() => {
		rebindUiList.call(UI);
		updateListHead();
		requestAnimationFrame(() => updateListHead());
	});
	// 搜索框宽度依赖布局尺寸：观察页面 frame，尺寸一变化就重算（懒挂载/切页/拖拽/窗口缩放）
	const pageEl = uiNodes.pickHandle('elementPage')?.element();
	if (pageEl && typeof ResizeObserver !== 'undefined') {
		pageObserver = new ResizeObserver(() => updateListHead());
		pageObserver.observe(pageEl);
	}
	onUnmounted(() => {
		pageObserver?.disconnect();
		pageObserver = null;
		dispose();
		clearUiNode('list', listEl.value?.root ?? null);
	});
});
</script>
