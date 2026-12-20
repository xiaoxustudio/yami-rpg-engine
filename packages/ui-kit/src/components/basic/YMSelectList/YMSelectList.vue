<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import { clamp, getWindowFramesLength, rect } from '../../../utils/dom';
import { ROW_HEIGHT } from '../../../utils/common-list';
import { useEventListener } from '../../../composables/useEventListener';
import {
	commitTargetInput,
	targetItems,
	targetValue,
	type SelectItem,
	type SelectTarget
} from './select-list-api';

interface Props {
	id?: string;
	setTooltip?: (el: HTMLElement, tip: string) => void;
}

const props = withDefaults(defineProps<Props>(), {
	id: '',
	setTooltip: undefined
});

const root = ref<HTMLElement | null>(null);
const items = ref<SelectItem[]>([]);
const selectedIndex = ref(-1);
const target = ref<SelectTarget | null>(null);
const openState = ref(false);
const boxStyle = ref<Record<string, string>>({});

const applyTooltip = (el: HTMLElement, tip: string): void => {
	if (props.setTooltip) props.setTooltip(el, tip);
	else el.title = tip;
};

const bindItem = (item: SelectItem, target: unknown): void => {
	if (target instanceof HTMLElement && item.tip) applyTooltip(target, item.tip);
};

const read = (): unknown => {
	const index = selectedIndex.value;
	return index >= 0 ? items.value[index]?.value : undefined;
};

const windowResize = (): void => {
	const current = target.value;
	if (!current) return;
	const bounds = rect(current);
	const count = items.value.length;
	const space = window.innerHeight - bounds.bottom;
	const below = space >= Math.min(count, 10) * ROW_HEIGHT;
	const capacity = below ? Math.floor(space / ROW_HEIGHT) : Math.floor(bounds.top / ROW_HEIGHT);
	const lines = Math.max(0, Math.min(count, capacity, 30));
	const top = below ? bounds.bottom : bounds.top - lines * ROW_HEIGHT;
	boxStyle.value = {
		left: `${bounds.left}px`,
		top: `${top}px`,
		width: `calc(${bounds.width}px - var(--2dpx))`,
		height: `${lines * ROW_HEIGHT}px`,
		zIndex: String(getWindowFramesLength())
	};
};

const scrollToSelection = (): void => {
	const el = root.value;
	const index = selectedIndex.value;
	if (!el || index < 0 || !openState.value) return;
	const viewHeight = el.clientHeight;
	if (viewHeight <= 0) return;
	const scrollTop = clamp(
		el.scrollTop,
		index * ROW_HEIGHT + ROW_HEIGHT - viewHeight,
		index * ROW_HEIGHT
	);
	if (el.scrollTop !== scrollTop) el.scrollTop = scrollTop;
};

const write = (value: unknown): void => {
	const list = items.value;
	if (list.length === 0) return;
	let index = 0;
	for (let i = 0; i < list.length; i++) {
		if (list[i].value === value) {
			index = i;
			break;
		}
	}
	selectedIndex.value = index;
};

const open = (next: SelectTarget): void => {
	close();
	target.value = next;
	items.value = targetItems(next).slice();
	selectedIndex.value = -1;
	openState.value = true;
	windowResize();
	write(targetValue(next));
	void nextTick(() => {
		scrollToSelection();
	});
};

const close = (): void => {
	openState.value = false;
	target.value = null;
	items.value = [];
	selectedIndex.value = -1;
};

const select = (index: number): void => {
	if (typeof index !== 'number' || index < 0 || index >= items.value.length) return;
	selectedIndex.value = index;
};

const reselect = (offset: number): void => {
	const count = items.value.length;
	if (count === 0) return;
	const current = selectedIndex.value;
	if (current < 0) {
		selectedIndex.value = offset > 0 ? 0 : count - 1;
		return;
	}
	selectedIndex.value = clamp(current + offset, 0, count - 1);
};

const pageUp = (selectFlag: boolean): void => {
	const el = root.value;
	if (!el) return;
	const scrollLines = Math.max(1, Math.floor(el.clientHeight / ROW_HEIGHT) - 1);
	if (selectFlag) {
		const bottom = el.scrollTop + el.clientHeight;
		const bottomIndex = Math.floor(bottom / ROW_HEIGHT) - 1;
		const index = Math.max(0, Math.min(selectedIndex.value, bottomIndex) - scrollLines);
		select(index);
	}
	el.scrollTop = Math.max(0, el.scrollTop - scrollLines * ROW_HEIGHT);
};

const pageDown = (selectFlag: boolean): void => {
	const el = root.value;
	if (!el) return;
	const count = items.value.length;
	const scrollLines = Math.max(1, Math.floor(el.clientHeight / ROW_HEIGHT) - 1);
	if (selectFlag) {
		const topIndex = Math.floor(el.scrollTop / ROW_HEIGHT);
		const index = Math.min(Math.max(selectedIndex.value, topIndex) + scrollLines, count - 1);
		select(index);
	}
	el.scrollTop += scrollLines * ROW_HEIGHT;
};

const pointermove = (event: PointerEvent): void => {
	const element = (event.target as HTMLElement).closest('.select-item') as HTMLElement | null;
	if (!element) return;
	const index = Number(element.dataset.index);
	if (Number.isInteger(index) && index !== selectedIndex.value) {
		selectedIndex.value = index;
	}
};

const windowKeydown = (event: KeyboardEvent): void => {
	event.preventDefault();
	event.stopPropagation();
	switch (event.code) {
		case 'Escape':
			close();
			break;
		case 'Enter':
		case 'NumpadEnter': {
			const value = read();
			if (value !== undefined) commitTargetInput(target.value, value);
			close();
			break;
		}
		case 'ArrowUp':
			reselect(-1);
			void nextTick(scrollToSelection);
			break;
		case 'ArrowDown':
			reselect(1);
			void nextTick(scrollToSelection);
			break;
		case 'Home': {
			const el = root.value;
			if (el) el.scrollTop = 0;
			select(0);
			break;
		}
		case 'End': {
			const el = root.value;
			if (el) el.scrollTop = el.scrollHeight;
			select(items.value.length - 1);
			break;
		}
		case 'PageUp':
			pageUp(true);
			break;
		case 'PageDown':
			pageDown(true);
			break;
	}
};

const windowPointerdown = (event: PointerEvent): void => {
	switch (event.button) {
		case 0: {
			const current = target.value;
			if (!current) return;
			const eventTarget = event.target as HTMLElement;
			if (eventTarget === root.value) {
				event.preventDefault();
				return;
			}
			if (eventTarget.closest('.select-box') === current) {
				event.stopImmediatePropagation();
				close();
				return;
			}
			const item = eventTarget.closest('.select-item') as HTMLElement | null;
			if (item && root.value?.contains(item)) {
				event.preventDefault();
				if (event.altKey) return;
				const index = Number(item.dataset.index);
				const value = items.value[index]?.value;
				commitTargetInput(current, value);
			}
			close();
			return;
		}
		case 2:
			close();
			return;
	}
};

const windowBlur = (): void => {
	close();
};

const clear = (): HTMLElement | undefined => {
	close();
	return root.value ?? undefined;
};

useEventListener(window, 'keydown', windowKeydown as EventListener, {
	enabled: openState,
	native: { capture: true }
});
useEventListener(window, 'pointerdown', windowPointerdown as EventListener, {
	enabled: openState,
	native: { capture: true }
});
useEventListener(window, 'resize', windowResize, { enabled: openState });
useEventListener(window, 'blur', windowBlur, { enabled: openState });

onMounted(() => {
	if (root.value) root.value.tabIndex = -1;
});

defineExpose({
	open,
	close,
	read,
	write,
	select,
	unselect: () => {
		selectedIndex.value = -1;
	},
	reselect,
	resize: windowResize,
	scrollToSelection,
	clear,
	root,
	target
});
</script>

<template>
	<div
		ref="root"
		v-show="openState"
		class="select-list"
		:id="props.id"
		:style="boxStyle"
		@pointermove="pointermove"
	>
		<div
			v-for="(item, index) in items"
			:key="index"
			class="select-item"
			:class="{ selected: index === selectedIndex }"
			:data-index="index"
			:ref="(target) => bindItem(item, target)"
		>
			{{ item.name }}
		</div>
	</div>
</template>

<style module lang="scss">
:global(:where(.select-list)) {
	display: block;
	position: fixed;
	overflow-y: auto;
	user-select: none;
}

:global(:where(.select-item)) {
	display: block;
	height: 20px;
	line-height: 20px;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.select-item.selected)) {
	color: var(--ym-color-on-primary);
	background-color: var(--ym-color-selected);
}
</style>
