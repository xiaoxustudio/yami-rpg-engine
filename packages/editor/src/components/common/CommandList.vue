<template>
	<YMCommandList ref="ym" :id="props.id" :options="commandListOptions" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { YMCommandList, getElementApi } from '@yami/ui-kit';
import { commandListOptions } from '@app/components/command-list';
import {
	applyCommandListInstanceOverride,
	ensureUpdateCommandElementOverride
} from '@app/module/eslints';

interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), { id: '' });

/**
 * YMCommandList 暴露的是**能力对象**（api，元素只作 DOM）：
 * 包装层转发时必须调 api 上的方法，不能拿 root 元素去摸 —— 元素上没有这些方法，
 * 旧写法会静默 no-op（事件编辑器「执行内容」空白就是它）。
 */
const ym = ref<({ root: HTMLElement | null } & Record<string, unknown>) | null>(null);

const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);

const method = (name: string) => {
	return (...args: unknown[]): unknown => {
		// YMCommandList 把能力装在**元素原型**上（createCommandListApi 里 setPrototypeOf），
		// 实例 expose 只有 root。所以优先调元素方法，旁表 api 作兜底。
		const el = root.value as
			| (HTMLElement & Record<string, (...a: unknown[]) => unknown>)
			| null;
		const elFn = el?.[name];
		if (typeof elFn === 'function') {
			return elFn.apply(el, args);
		}
		const api = (el ? getElementApi(el) : null) as Record<
			string,
			(...a: unknown[]) => unknown
		> | null;
		const apiFn = api?.[name];
		return typeof apiFn === 'function' ? apiFn.apply(api, args) : undefined;
	};
};

defineExpose({
	root,
	read: method('read'),
	write: method('write'),
	update: method('update'),
	resize: method('resize'),
	updateHeadAndFoot: method('updateHeadAndFoot'),
	updateOnResize: method('updateOnResize'),
	createFoldedCommandBuffer: method('createFoldedCommandBuffer'),
	createItems: method('createItems'),
	createCommandBuffer: method('createCommandBuffer'),
	updateCommandElement: method('updateCommandElement'),
	updateCommandElementFold: method('updateCommandElementFold'),
	deleteCommandBuffers: method('deleteCommandBuffers'),
	createBlankElement: method('createBlankElement'),
	computeTextIndent: method('computeTextIndent'),
	select: method('select'),
	selectMultiple: method('selectMultiple'),
	selectAll: method('selectAll'),
	unselect: method('unselect'),
	reselect: method('reselect'),
	selectUp: method('selectUp'),
	selectDown: method('selectDown'),
	pageUp: method('pageUp'),
	pageDown: method('pageDown'),
	selectMultipleTo: method('selectMultipleTo'),
	selectMultipleUp: method('selectMultipleUp'),
	selectMultipleDown: method('selectMultipleDown'),
	scrollToSelection: method('scrollToSelection'),
	scrollAndResize: method('scrollAndResize'),
	getRangeByIndex: method('getRangeByIndex'),
	getRangeByData: method('getRangeByData'),
	getSelectionRows: method('getSelectionRows'),
	getSelectedCommand: method('getSelectedCommand'),
	isParentEnabled: method('isParentEnabled'),
	insert: method('insert'),
	edit: method('edit'),
	fold: method('fold'),
	unfoldCommand: method('unfoldCommand'),
	reselectAfterFolding: method('reselectAfterFolding'),
	toggle: method('toggle'),
	enableItems: method('enableItems'),
	disableItems: method('disableItems'),
	copy: method('copy'),
	copyAsText: method('copyAsText'),
	readRows: method('readRows'),
	insertCommandsAt: method('insertCommandsAt'),
	copyAsJSCode: method('copyAsJSCode'),
	generateExecutableCode: method('generateExecutableCode'),
	paste: method('paste'),
	delete: method('delete'),
	undo: method('undo'),
	redo: method('redo'),
	save: method('save'),
	getSelectionPosition: method('getSelectionPosition'),
	clearElements: method('clearElements'),
	clear: method('clear'),
	analyzeVariables: method('analyzeVariables'),
	scheduleCheckVariables: method('scheduleCheckVariables'),
	checkVariables: method('checkVariables'),
	tryGetEventId: method('tryGetEventId'),
	listFocus: method('listFocus'),
	listBlur: method('listBlur'),
	findString: method('findString'),
	scrollToRow: method('scrollToRow'),
	keydown: method('keydown'),
	pointerdown: method('pointerdown'),
	pointerup: method('pointerup'),
	doubleclick: method('doubleclick'),
	windowPointerup: method('windowPointerup'),
	windowPointermove: method('windowPointermove'),
	windowVariableChange: method('windowVariableChange'),
	on: method('on')
});

onMounted(() => {
	const el = root.value;
	if (!el) return;
	ensureUpdateCommandElementOverride();
	applyCommandListInstanceOverride(el);
});
</script>
