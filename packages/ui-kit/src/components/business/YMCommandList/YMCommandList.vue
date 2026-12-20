<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import {
	commandListStatics,
	createCommandListApi,
	type CommandListApiOptions,
	type CommandRowDescriptor,
	type CommandTextView
} from './command-api';

interface Props {
	id?: string;
	options?: CommandListApiOptions | null;
}

interface CommandListRootElement extends HTMLElement {
	resize: EventListener;
	listFocus: EventListener;
	listBlur: EventListener;
	keydown: EventListener;
	pointerdown: EventListener;
	pointerup: EventListener;
	windowVariableChange: EventListener;
	getRowModel: () => { rows: CommandRowDescriptor[] };
	computeTextIndent: (indent: number) => string;
	elements?: {
		count: number;
		[i: number]: (HTMLElement & { dataIndent?: number; dataKey?: boolean }) | undefined;
	};
	bindRowElement: (element: HTMLElement, index: number) => void;
}

interface CommandTextElement extends HTMLElement {
	varSpace?: string;
	varType?: string;
	varKey?: string;
	varId?: string;
	currentType?: string;
}

const props = withDefaults(defineProps<Props>(), {
	options: null
});

const root = ref<HTMLElement | null>(null);

interface CommandRenderRow extends CommandRowDescriptor {
	lineMargins: string[];
	lineClasses: string[][];
}

const rows = shallowRef<CommandRenderRow[]>([]);
const tooltipBound = new WeakSet<HTMLElement>();
const hover = ref<{ start: number; end: number; indent: number } | null>(null);

function hoverRow(index: number): void {
	const el = root.value as CommandListRootElement | null;
	const list = el?.elements;
	if (!list) return;
	const count = list.count;
	if (count === 0) return;
	let start = Math.min(Math.max(index, 0), count - 1);
	let end = start;
	let indent = Infinity;
	for (let i = start; i <= end; i++) {
		const element = list[i];
		if (!element) continue;
		if (element.dataIndent !== undefined && element.dataIndent < indent) {
			indent = element.dataIndent;
		}
	}
	for (let i = start; i >= 0; i--) {
		const element = list[i];
		if (element && element.dataIndent === indent && element.dataKey === true) {
			start = i;
			break;
		}
	}
	for (let i = end + 1; i < count; i++) {
		const element = list[i];
		if (
			element &&
			(element.dataIndent! < indent ||
				(element.dataIndent === indent && element.dataKey === true))
		) {
			end = i - 1;
			break;
		}
	}
	hover.value = indent === Infinity ? null : { start, end, indent };
}

function clearHover(): void {
	hover.value = null;
}

function isHovered(row: CommandRenderRow, indent: number): boolean {
	const state = hover.value;
	return (
		state !== null &&
		row.index >= state.start &&
		row.index <= state.end &&
		state.indent === indent &&
		row.indent >= indent
	);
}

function computeLineClasses(rows: CommandRenderRow[]): string[][][] {
	const classes = rows.map((row) => Array.from({ length: row.indent + 1 }, () => [] as string[]));
	let nextIndent = Infinity;
	for (let i = rows.length - 1; i >= 0; i--) {
		const row = rows[i];
		const indent = row.indent;
		const lineClasses = classes[i];
		const deepest = lineClasses[indent];
		if (deepest !== undefined) {
			if (row.hasDataItem) {
				if (row.fold) deepest.push('line-start');
				else if (row.mark === 'footer') deepest.push('line-end');
				else if (row.mark !== 'option') deepest.push('line-hide');
			} else {
				deepest.push('line-hide');
			}
		}
		for (let level = 0; level < indent; level++) {
			const line = lineClasses[level];
			if (line === undefined) continue;
			if (!row.hasDataItem) continue;
			if (nextIndent !== Infinity && nextIndent >= level) continue;
			line.push('line-end');
		}
		if (row.hasDataItem) nextIndent = indent;
	}
	return classes;
}

function refreshRows(): void {
	const el = root.value as CommandListRootElement | null;
	if (!el?.getRowModel) return;
	rows.value = el.getRowModel().rows.map((row) => {
		const renderRow = row as CommandRenderRow;
		renderRow.lineMargins = Array.from({ length: row.indent + 1 }, (_, indent) =>
			el.computeTextIndent(indent)
		);
		return renderRow;
	});
	const lineClasses = computeLineClasses(rows.value);
	rows.value.forEach((row, index) => {
		row.lineClasses = lineClasses[index];
	});
	void nextTick().then(() => {
		const node = root.value as CommandListRootElement | null;
		if (!node?.bindRowElement) return;
		const list = node.querySelectorAll('.command-item');
		rows.value.forEach((row, i) => {
			const element = list[i];
			if (element instanceof HTMLElement) bindTemplateRow(node, element, row.index);
		});
		(node as { updateLineClasses?: () => void }).updateLineClasses?.();
	});
}

/** `:ref` 回写桥：把模板挂出的行交给 api（挂数据 + fold 把手 + 既有的 updateCommandElement） */
function bindTemplateRow(host: CommandListRootElement, target: HTMLElement, index: number): void {
	(target as HTMLElement & { templateRow?: boolean }).templateRow = true;
	host.bindRowElement(target, index);
}

function bindRow(row: CommandRenderRow, target: unknown): void {
	const el = root.value as CommandListRootElement | null;
	if (!(target instanceof HTMLElement) || !el?.bindRowElement) return;
	bindTemplateRow(el, target, row.index);
}

function bindText(view: CommandTextView, target: unknown): void {
	if (!(target instanceof HTMLElement)) return;
	const text = target as CommandTextElement;
	text.varSpace = view.varSpace;
	text.varType = view.varType;
	text.varKey = view.varKey;
	text.varId = view.varId;
	text.currentType = view.varType ?? '';
	if (view.tooltip && !tooltipBound.has(target)) {
		tooltipBound.add(target);
		props.options?.setTooltip?.(target, view.tooltip);
	}
}

function textPointerEnter(view: CommandTextView): void {
	if (!view.varSpace) return;
	commandListStatics.textPointerenter.call(view as never);
}

function textPointerLeave(): void {
	commandListStatics.textPointerleave();
}

defineExpose({
	root
});

onMounted(() => {
	const el = root.value;
	if (!el) return;
	createCommandListApi(el, props.options ?? {});
	el.addEventListener('update', refreshRows);
	el.addEventListener('rowmodel', refreshRows);
	refreshRows();
});

onBeforeUnmount(() => {
	const el = root.value as CommandListRootElement | null;
	if (!el) return;
	el.removeEventListener('update', refreshRows);
	el.removeEventListener('rowmodel', refreshRows);
	el.removeEventListener('scroll', el.resize);
	el.removeEventListener('focus', el.listFocus);
	el.removeEventListener('blur', el.listBlur);
	el.removeEventListener('keydown', el.keydown);
	el.removeEventListener('pointerdown', el.pointerdown);
	el.removeEventListener('pointerup', el.pointerup);
	window.removeEventListener('variablechange', el.windowVariableChange);
});
</script>

<template>
	<div ref="root" class="command-list" :id="props.id">
		<div
			v-for="row in rows"
			:key="row.key"
			:ref="(el) => bindRow(row, el)"
			class="command-item"
			@mouseenter="hoverRow(row.index)"
			@mouseleave="clearHover"
			:class="[
				row.mark,
				{ selected: row.selected, disabled: row.disabled, folded: row.folded }
			]"
			:style="{ marginTop: `${row.marginTop}px`, marginBottom: `${row.marginBottom}px` }"
		>
			<span
				v-for="(margin, indent) in row.lineMargins"
				:key="indent"
				class="command-line"
				:class="[...(row.lineClasses?.[indent] ?? []), { hover: isHovered(row, indent) }]"
				:data-indent="indent"
				:style="{ marginLeft: margin }"
			/>
			<span v-if="row.dataKey" class="command-mark-major">&gt;</span>
			<span v-else class="command-mark-minor">:</span>
			<span v-if="row.fold" class="command-fold" />
			<div
				v-for="(view, textIndex) in row.textViews"
				:key="textIndex"
				:ref="(el) => bindText(view, el)"
				class="command-text"
				:class="view.classes"
				:data-name="view.name"
				@pointerenter="textPointerEnter(view)"
				@pointerleave="textPointerLeave"
			>
				{{ view.text }}
			</div>
		</div>
	</div>
</template>

<style module lang="scss">
:global(:where(.command-list)) {
	display: block;
	width: 100%;
	height: 100%;
	overflow-y: auto;

	overflow-anchor: none;
	font-family: var(--font-family-mono);
	user-select: none;
}

:global(:where(.command-item)) {
	display: block;
	position: relative;
	padding-left: 56px;
	padding-right: 8px;
	height: 20px;
	line-height: 20px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.command-item.selected)) {
	color: var(--ym-color-on-primary);
	background-color: var(--ym-color-selected);
}

:global(:where(.command-line.hover)) {
	border-left-color: var(--command-line-hover-color);
	border-bottom-color: var(--command-line-hover-color) !important;
}

:global(:where(.command-line)) {
	position: absolute;
	height: 100%;
	pointer-events: none;
	left: 47px;
}

:global(:where(.command-item .command-line)) {
	border-left: 1px solid var(--command-line-color);
}

:global(:where(.command-line.line-start)) {
	top: 18px;
}

:global(:where(.command-line.line-end)) {
	bottom: 10px;
	width: 6px;
	border-bottom: 1px solid var(--command-line-color);
}

:global(:where(.command-line.line-hide)) {
	visibility: hidden;
}

:global(:where(.command-item.header .command-mark-major)) {
	visibility: hidden;
}

:global(:where(.command-item.option .command-mark-major)) {
	visibility: hidden;
}

:global(:where(.command-item.footer .command-mark-major)) {
	visibility: hidden;
}

:global(:where(.command-item > span:not(.command-fold))) {
	pointer-events: none;
}

:global(:where(.command-fold)) {
	pointer-events: auto;
}

:global(:where(.command-text)),
:global(:where(.command-mark-minor)) {
	display: inline;
}

:global(:where(.command-item.item .command-mark-major))::before {
	content: '>';
}

:global(:where(.command-item.disabled.selected > .command-text:not(.transparent))) {
	pointer-events: auto;
	color: var(--text-color-accelerator-selected) !important;
}

:global(:where(.command-item.disabled:not(.selected) > .command-mark-major)),
:global(:where(.command-item.disabled:not(.selected) > .command-mark-minor)),
:global(:where(.command-item.disabled:not(.selected) > .command-fold)),
:global(:where(.command-item.disabled:not(.selected) > .command-text:not(.transparent))),
:global(:where(.command-item.disabled:not(.selected) > .text)) {
	color: var(--command-color-mark-minor) !important;
}

:global(:where(.command-item:not(.selected):hover)) {
	background-color: var(--list-item-background-hover);
}

:global(:where(.command-item > .transparent)) {
	color: transparent;
	text-shadow: none;
}

:global(:where(.command-item:not(.selected) > .element)) {
	color: var(--command-color-element);
}

:global(:where(.command-item:not(.selected) > .gray)) {
	color: var(--command-color-gray);
}

:global(:where(.command-item:not(.selected) > .text)) {
	color: var(--command-color-text);
}

:global(:where(.command-item:not(.selected) > .variable)) {
	color: var(--command-color-variable);
}

:global(:where(.command-item:not(.selected) > .flow)) {
	color: var(--command-color-flow);
}

:global(:where(.command-item:not(.selected) > .label)) {
	color: var(--command-color-label);
}

:global(:where(.command-item:not(.selected) > .comment)) {
	color: var(--command-color-comment);
}

:global(:where(.command-item:not(.selected) > .wait)) {
	color: var(--command-color-wait);
}

:global(:where(.command-item:not(.selected) > .object)) {
	color: var(--command-color-object);
}

:global(:where(.command-item:not(.selected) > .audio)) {
	color: var(--command-color-audio);
}

:global(:where(.command-item:not(.selected) > .actor)) {
	color: var(--command-color-actor);
}

:global(:where(.command-item:not(.selected) > .skill)) {
	color: var(--command-color-skill);
}

:global(:where(.command-item:not(.selected) > .inventory)) {
	color: var(--command-color-inventory);
}

:global(:where(.command-item:not(.selected) > .scene)) {
	color: var(--command-color-scene);
}

:global(:where(.command-item:not(.selected) > .network)) {
	color: var(--command-color-network);
}

:global(:where(.command-item:not(.selected) > .system)) {
	color: var(--command-color-system);
}

:global(:where(.command-item:not(.selected) > .custom)) {
	color: var(--command-color-custom);
}

:global(:where(.command-item:not(.disabled) > .invalid)),
:global(:where(.command-item:not(.disabled) > .error)) {
	text-decoration: underline wavy var(--command-color-invalid-wave);
}

:global(:where(.command-item:not(.selected) > .normal)) {
	color: var(--text-color);
}

:global(:where(.command-item:not(.selected) > .global-var)) {
	color: var(--command-color-global-var);
}

:global(:where(.command-item:not(.selected) > .identifier)) {
	color: var(--command-color-identifier);
}

:global(:where(.command-item:not(.selected) > .identifier.no-ref)) {
	color: var(--command-color-identifier-no-ref);
}

:global(:where(.command-item:not(.selected) > .delimiter)) {
	color: var(--command-color-delimiter);
}

:global(:where(.command-item:not(.selected) > .operator)) {
	color: var(--command-color-operator);
}

:global(:where(.command-item:not(.selected) > .boolean)) {
	color: var(--command-color-boolean);
}

:global(:where(.command-item:not(.selected) > .number)) {
	color: var(--command-color-number);
}

:global(:where(.command-item:not(.selected) > .string)) {
	color: var(--command-color-string);
}

:global(:where(.command-item:not(.selected) > .file)) {
	color: var(--command-color-file);
}

:global(:where(.command-item:not(.selected) > .preset)) {
	color: var(--command-color-preset);
}

:global(:where(.command-item:not(.selected) > .weak)) {
	color: var(--command-color-weak);
}

:global(:where(.command-list.alt > .command-item.global-event)) {
	background-color: var(--command-global-event-link-background);
	cursor: pointer;
}

:global(:where(.command-list.alt > .command-item.global-event > .file)) {
	font-weight: bold;
	color: var(--command-color-audio) !important;
}

:global(:where(.command-item.folded))::after {
	content: ' ......';
}

:global(:where(.command-fold)) {
	position: absolute;
	margin: 3px 0;
	left: 40px;
	width: 14px;
	height: 14px;
	line-height: 12px;
	text-indent: 0;
	text-align: center;
	background-color: var(--input-background);
	border: var(--command-gutter-border);
	border-style: solid;
	left: auto;
	margin-left: -16px;
}

:global(:where(.command-item.selected > .command-fold)) {
	background-color: transparent;
	border-color: var(--ym-color-selected-border);
}

:global(:where(.command-fold:hover)) {
	background-color: var(--command-fold-background-hover) !important;
	border-color: var(--command-fold-background-hover);
}

:global(:where(.command-fold:active)) {
	background-color: var(--command-fold-background-active) !important;
	border-color: var(--command-fold-background-active);
}

:global(:where(.command-mark-major)) {
	letter-spacing: 2px;
	position: absolute;
	text-indent: 0px;
	width: 0px;
	margin-left: -12px;
}

:global(:where(.command-mark-minor)) {
	letter-spacing: 2px;
	color: var(--command-color-mark-minor);
}

:global(:where(.command-item.selected > .command-mark-minor)) {
	color: var(--command-color-mark-minor-selected);
}

:global(:where(.command-text-identifier)) {
	transition-property: background-color;
	transition-duration: 0.2s;
	transition-delay: 0.2s;
}

:global(:where(.command-text-highlight.boolean-type)) {
	background-color: var(--command-text-background-highlight-boolean) !important;
}

:global(:where(.command-text-highlight.number-type)) {
	background-color: var(--command-text-background-highlight-number) !important;
}

:global(:where(.command-text-highlight.string-type)) {
	background-color: var(--command-text-background-highlight-string) !important;
}

:global(:where(.command-text-highlight.object-type)) {
	background-color: var(--command-text-background-highlight-object) !important;
}

:global(:where(.command-text-highlight.any-type)) {
	background-color: var(--command-text-background-highlight-any) !important;
}

:global(:where(.field-set > .command-list)) {
	position: absolute;
	padding: 10px 0;
	width: 100%;
	height: 100%;
}
</style>
