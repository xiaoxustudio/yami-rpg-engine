<script setup lang="ts">
import {
	computed,
	defineComponent,
	nextTick,
	onBeforeUnmount,
	onMounted,
	onUpdated,
	ref,
	shallowRef,
	watch,
	type PropType,
	type VNodeChild
} from 'vue';
import { createTreeListHandle, type TreeListHost } from './tree-api';
import type { TreeItem } from './tree-core';
import {
	ROW_HEIGHT,
	type TreeRenderRow,
	type TreeRenderState,
	type TreeRowClassChange
} from './tree-render';

interface Props {
	id?: string;
	padded?: boolean;
	renderNodeExtras?: (item: unknown, container: HTMLElement) => void;
	renderNodeIcon?: (item: unknown, container: HTMLElement) => void;
	renderNodeExtrasContent?: (item: unknown) => VNodeChild;
	renderNodeIconContent?: (item: unknown) => VNodeChild;
	rowClassName?: (item: unknown) => TreeRowClassChange;
}

const props = withDefaults(defineProps<Props>(), {
	padded: false
});

const NodeContent = defineComponent({
	props: {
		renderer: Function as PropType<(item: unknown) => VNodeChild>,
		item: { required: true },
		version: { type: Number, default: 0 }
	},
	setup(props) {
		return () => {
			try {
				return props.renderer?.(props.item) ?? null;
			} catch (error) {
				console.error('[tree-list] node content render failed:', error);
				return null;
			}
		};
	}
});

const root = ref<HTMLElement | null>(null);
const list = shallowRef<TreeListHost | null>(null);
const state = shallowRef<TreeRenderState | null>(null);
const withRegistryOverrides = (current: TreeRenderState, row: TreeRenderRow): TreeRenderRow => {
	const override = current.textOverrides.get(row.item);
	const classes = current.itemClasses.get(row.item);
	if (override === undefined && classes === undefined) return row;
	const next = { ...row };
	if (override !== undefined) next.name = override;
	if (classes !== undefined) next.extraClasses = Array.from(classes);
	return next;
};

const windowRows = computed<TreeRenderRow[]>(() => {
	const current = state.value;
	if (current === null) return [];
	void current.version.value;
	return current.rows.value
		.slice(current.start.value, current.end.value)
		.map((row) => withRegistryOverrides(current, row));
});

const listOf = (): TreeListHost | null => list.value;

const rowClasses = (row: TreeRenderRow): string[] => {
	const base = [
		row.selected ? 'selected' : '',
		row.expanded ? 'expanded' : '',
		row.hint ? 'hint' : '',
		...row.extraClasses
	];
	const change = props.rowClassName?.(row.item);
	if (!change) return base;
	let add: string[];
	let remove: string[];
	if (typeof change === 'string') {
		add = [change];
		remove = [];
	} else if (Array.isArray(change)) {
		add = change;
		remove = [];
	} else {
		add = change.add ?? [];
		remove = change.remove ?? [];
	}
	if (remove.length === 0) return [...base, ...add];
	const removed = new Set(remove);
	return [...base.filter((name) => !removed.has(name)), ...add];
};

const onRowRef = (item: TreeItem, el: unknown): void => {
	listOf()?.bindRow?.(item, el);
};

const onIconRef = (item: TreeItem, el: unknown): void => {
	if (el instanceof HTMLElement) listOf()?.bindNodeIcon?.(item, el);
};

const onExtrasRef = (item: TreeItem, el: unknown): void => {
	if (el instanceof HTMLElement) listOf()?.bindNodeExtras?.(item, el);
};

onMounted(() => {
	const el = root.value;
	if (!el) return;
	if (props.padded) el.setAttribute('padded', '');
	const host = createTreeListHandle(el, {
		renderNodeExtras: props.renderNodeExtras,
		renderNodeIcon: props.renderNodeIcon
	});
	list.value = host;
	state.value = host.renderState ?? null;
	if (state.value !== null) {
		watch(windowRows, () => {
			void nextTick(() => host.applyRowUpdaters?.());
		});
		void nextTick(() => host.applyRowUpdaters?.());
	}
});

onUpdated(() => {
	const host = listOf();
	if (host?.renderState === undefined) return;
	host.syncRenderWindow();
	host.applyRowUpdaters();
});

onBeforeUnmount(() => {
	list.value = null;
});

defineExpose({ root, list });
</script>

<template>
	<div ref="root" class="tree-list" :id="props.id" tabindex="0">
		<template v-if="state !== null">
			<div
				class="scroll-spacer top"
				:style="{ height: state.start.value * ROW_HEIGHT + 'px' }"
			/>
			<div
				v-for="row in windowRows"
				:key="row.key"
				:ref="(el) => onRowRef(row.item, el)"
				class="node-item"
				:class="rowClasses(row)"
				:style="{ textIndent: row.textIndent + 'px' }"
				draggable="true"
			>
				<span
					v-if="row.hasChildrenMark"
					class="folder-mark"
					:class="{ expanded: row.expanded }"
					:style="{ visibility: row.markVisible ? 'inherit' : 'hidden' }"
				/>
				<span
					:class="
						props.renderNodeIcon || props.renderNodeIconContent
							? 'tree-node-icon'
							: 'tree-node-icon-placeholder'
					"
					:ref="(el) => onIconRef(row.item, el)"
				>
					<NodeContent
						v-if="props.renderNodeIconContent"
						:renderer="props.renderNodeIconContent"
						:item="row.item"
						:version="state.version.value"
					/>
				</span>
				<span class="node-text">{{ row.name }}</span>
				<div
					v-if="props.renderNodeExtras || props.renderNodeExtrasContent"
					class="tree-node-extras"
					:ref="(el) => onExtrasRef(row.item, el)"
				>
					<NodeContent
						v-if="props.renderNodeExtrasContent"
						:renderer="props.renderNodeExtrasContent"
						:item="row.item"
						:version="state.version.value"
					/>
				</div>
			</div>
			<div
				class="scroll-spacer bottom"
				:style="{ height: (state.rows.value.length - state.end.value) * ROW_HEIGHT + 'px' }"
			/>
		</template>
	</div>
</template>

<style module lang="scss">
:global(.tree-list) {
	display: block;
	width: 100%;
	height: 100%;
	overflow-y: auto;
	user-select: none;
}

:global(.node-item) {
	display: block;
	position: relative;
	padding-right: 32px;
	height: 20px;
	line-height: 20px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(.node-item.selected) {
	color: var(--ym-color-on-primary);
	background-color: var(--ym-color-selected);
}

:global(.folder-mark) {
	display: inline-block;
	vertical-align: top;
	width: 16px;
	height: 20px;
}

:global(.node-icon) {
	display: inline-block;
	vertical-align: top;
	margin: 2px 2px 2px 0;
	width: 16px;
	height: 16px;
	line-height: 16px;
	font-size: 14px;
	font-family: var(--font-family-symbol);
	text-indent: 0;
	text-align: center;
	pointer-events: none;
}

:global(:where(.tree-node-icon)) {
	display: inline-block;
	vertical-align: top;
	width: 16px;
	height: 20px;
	margin: 0 2px 0 0;
	text-indent: 0;
	pointer-events: none;
}

:global(:where(.tree-node-extras)) {
	display: contents;
}

:global(:where(.drag-and-drop-hint)) {
	position: absolute;
	pointer-events: none;
	z-index: 0;
}

:global(.tree-list:not(.dragging) > .node-item:hover) {
	background-color: var(--list-item-background-hover);
}

:global(.tree-list:focus > .node-item.selected) {
	color: var(--ym-color-contrast);
	background-color: var(--selected-background);
}

:global(.tree-list:not(:focus) > .node-item.selected) {
	background-color: var(--selected-background-blur);
}

:global(.node-item.highlight) {
	color: var(--toolbar-item-color-highlight) !important;
}

:global(.node-item.hint) {
	color: var(--text-color-inverse);
}

:global(.node-item.plain) {
	padding: 0 10px;
}

:global(.node-item.weak) {
	color: var(--text-color-variable-init);
}

:global(.node-item.weak.selected) {
	color: var(--text-color-accelerator-selected) !important;
}

:global(.node-item.weak > .node-icon) {
	opacity: 0.3;
}

:global(.folder-mark::before) {
	content: '';
	display: block;
	position: absolute;
	margin: 5px 4px;
	border-top: 5px solid transparent;
	border-bottom: 5px solid transparent;
	border-left: 8px solid var(--folder-mark-color);
}

:global(.folder-mark.expanded::before) {
	margin: 6px 3px;
	border-left: 5px solid transparent;
	border-right: 5px solid transparent;
	border-top: 8px solid var(--folder-mark-color);
	border-bottom: none;
}

:global(:focus > .selected > .node-icon.icon-folder),
:global(:focus > .selected > .node-icon.icon-ui-image),
:global(:focus > .selected > .node-icon.icon-ui-text),
:global(:focus > .selected > .node-icon.icon-ui-textbox),
:global(:focus > .selected > .node-icon.icon-ui-dialogbox),
:global(:focus > .selected > .node-icon.icon-ui-progressbar),
:global(:focus > .selected > .node-icon.icon-ui-video),
:global(:focus > .selected > .node-icon.icon-ui-window),
:global(:focus > .selected > .node-icon.icon-ui-container),
:global(:focus > .selected > .node-icon.icon-ui-reference) {
	background-color: var(--ym-color-contrast);
}

:global(.node-icon.icon-boolean),
:global(.node-icon.icon-number),
:global(.node-icon.icon-string),
:global(.node-icon.icon-object),
:global(.node-icon.icon-any),
:global(.node-icon.icon-label) {
	margin: 6px 6px 6px 4px;
	width: 8px;
	height: 8px;
	border-radius: 50%;
}

:global(.node-icon.icon-boolean) {
	background-color: var(--variable-color-boolean);
}

:global(.node-icon.icon-number) {
	background-color: var(--variable-color-number);
}

:global(.node-icon.icon-string) {
	background-color: var(--variable-color-string);
}

:global(.node-icon.icon-object) {
	background-color: var(--variable-color-object);
}

:global(.node-icon.icon-any) {
	background-color: var(--variable-color-any);
}

:global(.node-icon.icon-label) {
	background-color: var(--command-color-label);
}

:global(.node-icon.icon-note) {
	position: absolute;
	margin: 2px;
	right: 0;
	width: 16px;
	height: 16px;
	line-height: 16px;
	color: var(--text-color-variable-init);
}

:global(.selected > .node-icon.icon-note) {
	color: var(--text-color-accelerator-selected);
}

:global(:where(.icon-command)) {
	margin: 6px 6px 6px 4px;
	width: 8px;
	height: 8px;
	border-radius: 50%;
}

:global(:where(.icon-command.message)),
:global(:where(.icon-command.ui)) {
	background-color: var(--command-color-element);
}

:global(:where(.icon-command.message-comment)) {
	background-color: var(--command-color-comment);
}

:global(:where(.icon-command.variable)) {
	background-color: var(--command-color-variable);
}

:global(:where(.icon-command.flow)) {
	background-color: var(--command-color-flow);
}

:global(:where(.icon-command.flow-label)) {
	background-color: var(--command-color-label);
}

:global(:where(.icon-command.flow-wait)) {
	background-color: var(--command-color-wait);
}

:global(:where(.icon-command.object)) {
	background-color: var(--command-color-object);
}

:global(:where(.icon-command.audio)) {
	background-color: var(--command-color-audio);
}

:global(:where(.icon-command.actor)) {
	background-color: var(--command-color-actor);
}

:global(:where(.icon-command.skill)) {
	background-color: var(--command-color-skill);
}

:global(:where(.icon-command.inventory)) {
	background-color: var(--command-color-inventory);
}

:global(:where(.icon-command.scene)) {
	background-color: var(--command-color-scene);
}

:global(:where(.icon-command.network)) {
	background-color: var(--command-color-network);
}

:global(:where(.icon-command.system)) {
	background-color: var(--command-color-system);
}

:global(:where(.icon-command.system-javascript)) {
	background-color: var(--command-color-text);
}

:global(:where(.icon-command.custom)) {
	background-color: var(--command-color-custom);
}

:global(.node-icon.icon-folder) {
	background-color: var(--folder-icon-color);
	-webkit-mask-image: url(../../../Images/folder_folded.png?no-inline);
	mask-image: url(../../../Images/folder_folded.png?no-inline);
	-webkit-mask-size: 100%;
	mask-size: 100%;
}

:global(.node-icon.icon-folder.expanded) {
	-webkit-mask-image: url(../../../Images/folder_expanded.png?no-inline);
	mask-image: url(../../../Images/folder_expanded.png?no-inline);
	-webkit-mask-size: 100%;
	mask-size: 100%;
}

:global(.node-icon.icon-particle-image) {
	margin: 3px 3px 3px 1px;
	width: 14px;
	height: 14px;
	image-rendering: auto !important;
}

:global(:where(.icon-file)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/file_common.png?no-inline);
	mask-image: url(../../../Images/file_common.png?no-inline);
	-webkit-mask-size: 100%;
	mask-size: 100%;
}

:global(.tree-node-extras .node-icon.icon-conditional),
:global(.tree-node-extras .node-icon.icon-eventEnabled),
:global(.tree-node-extras .node-icon.icon-scriptEnabled),
:global(.tree-node-extras .node-icon.icon-loop) {
	margin: 3px -2px 3px 4px;
	width: 14px;
	height: 14px;
	line-height: 14px;
	font-size: 10px;
	font-weight: bold;
	font-family: Arial, var(--font-family-symbol);
	background-color: var(--node-bubble-background);
	border-radius: 25%;
}

:global(:where(.icon-conditional)) {
	color: var(--icon-conditional-color);
}

:global(:where(.icon-eventEnabled)) {
	color: var(--icon-eventEnabled-color);
}

:global(:where(.icon-scriptEnabled)) {
	color: var(--icon-scriptEnabled-color);
}

:global(:where(.icon-loop)) {
	color: var(--icon-loop-color);
}

:global(:where(.icon-scene-region)) {
	margin: 4px 4px 4px 2px;
	width: 12px;
	height: 12px;
	border: var(--node-icon-border);
}

:global(:where(.icon-scene-parallax)) {
	margin: 3px 3px 3px 1px;
	width: 14px;
	height: 14px;
	background-size: 100%;
	background-position: center;
	background-repeat: no-repeat;
	background-color: var(--parallax-icon-background);
}

:global(:where(.icon-ui-image)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 0;
	mask-position: 0 0;
}

:global(:where(.icon-ui-text)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -100%;
	mask-position: 0 -100%;
}

:global(:where(.icon-ui-textbox)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -200%;
	mask-position: 0 -200%;
}

:global(:where(.icon-ui-dialogbox)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -300%;
	mask-position: 0 -300%;
}

:global(:where(.icon-ui-progressbar)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -400%;
	mask-position: 0 -400%;
}

:global(:where(.icon-ui-button)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -500%;
	mask-position: 0 -500%;
}

:global(:where(.icon-ui-animation)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -600%;
	mask-position: 0 -600%;
}

:global(:where(.icon-ui-video)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -700%;
	mask-position: 0 -700%;
}

:global(:where(.icon-ui-window)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -800%;
	mask-position: 0 -800%;
}

:global(:where(.icon-ui-container)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -900%;
	mask-position: 0 -900%;
}

:global(:where(.icon-ui-reference)) {
	background-color: var(--file-icon-color);
	-webkit-mask-image: url(../../../Images/ui_components.png?no-inline);
	mask-image: url(../../../Images/ui_components.png?no-inline);
	-webkit-mask-size: 100% 1100%;
	mask-size: 100% 1100%;
	-webkit-mask-position: 0 -1000%;
	mask-position: 0 -1000%;
}

:global(:where(.icon-ui-reference-active)) {
	background-color: var(--reference-icon-color) !important;
}

:global(:where(.icon-ui-set-as-prefab)) {
	background-color: var(--prefab-icon-color) !important;
}

:global(.visibility-icon) {
	position: absolute;
	right: 16px;
	width: 16px;
	height: 20px;
	text-indent: 2px;
	font-family: var(--font-family-symbol);
	color: var(--node-icon-color);
}

:global(.lock-icon) {
	position: absolute;
	right: 0;
	width: 16px;
	height: 20px;
	text-indent: 2px;
	font-family: var(--font-family-symbol);
	color: var(--node-icon-color);
}

:global(:where(.node-icon-highlight)) {
	color: var(--node-icon-color-highlight);
}

:global(.visibility-icon:hover),
:global(.lock-icon:hover) {
	color: var(--text-color);
}

:global(:where(.node-list-text-box)) {
	display: inline-block;
	position: absolute;
	text-indent: 0;
	border-color: var(--input-border-color) !important;
}

:global(:where(.node-list-text-box-input)) {
	position: static;
	padding: 2px;
	text-align: inherit;
	vertical-align: top;
	color: var(--text-color-rename);
}

:global(.field-set > .tree-list) {
	position: absolute;
	padding: 10px 0;
	width: 100%;
	height: 100%;
}
</style>
