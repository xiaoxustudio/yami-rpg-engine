<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import {
	createCommonListCore,
	type CommonListItem,
	type RelativeDirection
} from './common-list-core';
import { createPayloadEvent } from '../../../utils/payload-event';

interface CommonListRow {
	key: number;
	index: number;
	item: CommonListItem;
}

const core = createCommonListCore();

interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), {});

const emit = defineEmits<{
	write: [value: unknown];
	select: [value: unknown];
	popup: [value: unknown, clientX: number, clientY: number];
}>();

const root = ref<HTMLElement | null>(null);
const rows = shallowRef<CommonListRow[]>([]);
const range = ref({ start: 0, end: 0 });
const headFoot = ref({ marginTop: 0, marginBottom: 0 });
const selectedIndex = ref(-1);

const source: CommonListItem[] = [];
const sourceKeys: number[] = [];
const rowElements = new WeakMap<HTMLElement, number>();
let sourceDirty = false;
let rowKeySeq = 0;
let writeEventEnabled = false;
let selectEventEnabled = false;
let popupEventEnabled = false;

const syncRows = (): void => {
	if (!sourceDirty) return;
	sourceDirty = false;
	rows.value = source.map((item, index) => ({
		key: sourceKeys[index],
		index,
		item
	}));
	if (selectedIndex.value >= rows.value.length) selectedIndex.value = -1;
};

const read = (): unknown => {
	const index = selectedIndex.value;
	if (index < 0) return undefined;
	return rows.value[index]?.item.value;
};

const emitWrite = (value: unknown): void => {
	if (writeEventEnabled) {
		const writeEvent = createPayloadEvent('write', {} as { value: unknown });
		writeEvent.value = value;
		root.value?.dispatchEvent(writeEvent);
	}
	emit('write', value);
};

const writeAt = (index: number): void => {
	selectedIndex.value = index;
	scrollToItem(index);
	emitWrite(rows.value[index].item.value);
};

const write = (value: unknown): void => {
	if (!root.value || rows.value.length === 0) return;
	selectedIndex.value = -1;
	const found = rows.value.findIndex((row) => row.item.value === value);
	const index = found < 0 ? 0 : found;
	writeAt(index);
};

const reload = (): HTMLElement => {
	source.length = 0;
	sourceKeys.length = 0;
	sourceDirty = false;
	rows.value = [];
	range.value = { start: 0, end: 0 };
	headFoot.value = { marginTop: 0, marginBottom: 0 };
	selectedIndex.value = -1;
	return root.value as HTMLElement;
};

const appendItem = (item: CommonListItem): void => {
	source.push(item);
	sourceKeys.push(++rowKeySeq);
	sourceDirty = true;
};

const updateItem = (index: number, patch: Partial<CommonListItem>): void => {
	const current = source[index];
	if (!current) return;
	source[index] = { ...current, ...patch };
	if (!sourceDirty) {
		const row = rows.value[index];
		if (row) {
			rows.value = rows.value.map((value, i) =>
				i === index ? { ...value, item: source[index] } : value
			);
		}
	}
};

const update = (): void => {
	syncRows();
	resize();
};

const updateHeadAndFoot = (): void => {
	const el = root.value;
	const count = rows.value.length;
	const { start, end } = range.value;
	if (!el || count === 0 || end <= start) {
		headFoot.value = { marginTop: 0, marginBottom: 0 };
		return;
	}
	const padded = !!(el as HTMLElement & { padded?: boolean }).padded;
	headFoot.value = core.computeHeadAndFootMargins(count, start, end, padded);
};

const resize = (): void => {
	syncRows();
	const el = root.value;
	if (!el) return;
	const ch = el.clientHeight;
	const count = rows.value.length;
	if (ch === 0) return;
	if (count === 0) {
		range.value = { start: 0, end: 0 };
		updateHeadAndFoot();
		return;
	}
	const nextRange = core.computeVisibleRange(el.scrollTop, ch, count);
	if (range.value.start !== nextRange.start || range.value.end !== nextRange.end) {
		range.value = nextRange;
	}
	updateHeadAndFoot();
};

const updateOnResize = (_element?: HTMLElement): void => {};

const scrollToItem = (index: number): void => {
	const el = root.value;
	if (!el) return;
	const scrollTop = core.computeItemScrollTop(el.scrollTop, index, el.clientHeight);
	if (el.scrollTop !== scrollTop) {
		el.scrollTop = scrollTop;
	}
};

const select = (index: number): void => {
	if (typeof index !== 'number' || index < 0 || index >= rows.value.length) return;
	if (selectedIndex.value !== index) {
		writeAt(index);
		if (selectEventEnabled) {
			const selectEvent = createPayloadEvent('select', {} as { value: unknown });
			selectEvent.value = rows.value[index].item.value;
			root.value?.dispatchEvent(selectEvent);
		}
		emit('select', rows.value[index].item.value);
	}
};

const unselect = (): void => {
	selectedIndex.value = -1;
};

const selectRelative = (direction: RelativeDirection): void => {
	const count = rows.value.length;
	if (count > 0) {
		const next = core.computeRelativeIndex(direction, count, selectedIndex.value);
		select(next);
	}
};

const clearElements = (start: number): void => {
	const length = Math.max(0, Math.min(start, source.length));
	source.length = length;
	sourceKeys.length = Math.min(sourceKeys.length, length);
	sourceDirty = true;
	syncRows();
};

const clear = (): HTMLElement => {
	unselect();
	source.length = 0;
	sourceKeys.length = 0;
	sourceDirty = false;
	rows.value = [];
	range.value = { start: 0, end: 0 };
	updateHeadAndFoot();
	return root.value as HTMLElement;
};

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => {
	const el = root.value;
	if (!el) return;
	el.addEventListener(type, listener, options);
	switch (type) {
		case 'write':
			writeEventEnabled = true;
			break;
		case 'select':
			selectEventEnabled = true;
			break;
		case 'popup':
			popupEventEnabled = true;
			break;
	}
};

const onScroll = (): void => {
	resize();
};

const keydown = (event: KeyboardEvent): void => {
	const el = root.value;
	if (!el) return;
	const cmdOrCtrlKey = event.ctrlKey || event.metaKey;
	if (cmdOrCtrlKey) {
		switch (event.code) {
			case 'ArrowUp':
				el.scrollTop -= 20;
				break;
			case 'ArrowDown':
				el.scrollTop += 20;
				break;
		}
	} else if (event.altKey) {
		return;
	} else {
		switch (event.code) {
			case 'Space':
				event.preventDefault();
				return;
			case 'ArrowUp':
				event.preventDefault();
				selectRelative('up');
				break;
			case 'ArrowDown':
				event.preventDefault();
				selectRelative('down');
				break;
		}
	}
};

const pointerdown = (event: PointerEvent): void => {
	switch (event.button) {
		case 0:
		case 2: {
			const target = event.target as HTMLElement | null;
			const element = target?.closest?.('.common-item') as HTMLElement | null;
			if (!element) break;
			const index = rowElements.get(element);
			if (index !== undefined && index !== selectedIndex.value) select(index);
			break;
		}
	}
};

const emitPopup = (value: unknown, clientX: number, clientY: number): void => {
	const el = root.value;
	if (!el) return;
	const popup = createPayloadEvent(
		'popup',
		{} as {
			value: unknown;
			clientX: number;
			clientY: number;
		}
	);
	popup.value = value;
	popup.clientX = clientX;
	popup.clientY = clientY;
	el.dispatchEvent(popup);
	emit('popup', popup.value, popup.clientX, popup.clientY);
};

const pointerup = (event: PointerEvent): void => {
	const el = root.value;
	if (!el) return;
	switch (event.button) {
		case 2:
			if (popupEventEnabled && document.activeElement === el) {
				const target = event.target as HTMLElement | null;
				const element = target?.closest?.('.common-item') as HTMLElement | null;
				const index = element ? rowElements.get(element) : undefined;
				if (index !== undefined && index === selectedIndex.value && rows.value[index]) {
					emitPopup(rows.value[index].item.value, event.clientX, event.clientY);
				} else {
					emitPopup(null, event.clientX, event.clientY);
				}
			}
			break;
	}
};

const visibleRows = computed<CommonListRow[]>(() =>
	rows.value.slice(range.value.start, range.value.end)
);

const rowStyle = (row: CommonListRow): Record<string, string> => {
	const style: Record<string, string> = {};
	const { start, end } = range.value;
	if (end > start) {
		if (row.index === start) style.marginTop = `${headFoot.value.marginTop}px`;
		if (row.index === end - 1) style.marginBottom = `${headFoot.value.marginBottom}px`;
	}
	return style;
};

const bindRow = (row: CommonListRow, target: unknown): void => {
	if (!(target instanceof HTMLElement)) return;
	rowElements.set(target, row.index);
	Object.defineProperty(target, 'dataValue', {
		configurable: true,
		get: () => row.item.value
	});
};

defineExpose({
	read,
	write,
	reload,
	appendItem,
	updateItem,
	update,
	resize,
	updateHeadAndFoot,
	updateOnResize,
	select,
	unselect,
	scrollToItem,
	selectRelative,
	clearElements,
	clear,
	on,
	root
});

onMounted(() => {
	const el = root.value;
	if (!el) return;
	el.tabIndex = 0;
});
</script>

<template>
	<div
		ref="root"
		class="common-list"
		:class="$style.list"
		:id="props.id"
		@scroll="onScroll"
		@keydown="keydown"
		@pointerdown="pointerdown"
		@pointerup="pointerup"
	>
		<div
			v-for="row in visibleRows"
			:key="row.key"
			class="common-item"
			:class="{
				selected: row.index === selectedIndex,
				'reference-comment': row.item.comment === true
			}"
			:style="rowStyle(row)"
			:ref="(target) => bindRow(row, target)"
		>
			<template v-if="row.item.count !== undefined && row.item.count > 1">
				{{ row.item.text }}
				<div class="reference-count text">{{ row.item.count }}</div>
			</template>
			<template v-else>{{ row.item.text }}</template>
		</div>
	</div>
</template>

<style module lang="scss">
.list {
	display: block;
	width: 100%;
	height: 100%;
	overflow-y: auto;
	user-select: none;
}

:global(:where(.common-list)) {
	overflow-x: hidden;
	overflow-y: auto;
}

:global(:where(.common-item)) {
	display: block;
	padding: 0 10px;
	height: 20px;
	line-height: 20px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.common-item:hover)) {
	background-color: var(--list-item-background-hover);
}

:global(:where(.common-list:focus > .common-item.selected)) {
	color: var(--ym-color-contrast);
	background-color: var(--selected-background);
}

:global(:where(.common-list:not(:focus) > .common-item.selected)) {
	background-color: var(--selected-background-blur);
}

:global(:where(.field-set > .common-list)) {
	position: absolute;
	padding: 10px 0;
	width: 100%;
	height: 100%;
}
</style>
