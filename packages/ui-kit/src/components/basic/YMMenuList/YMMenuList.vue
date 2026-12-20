<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { createMenuApi, type MenuApi, type MenuItem, type MenuOptions } from './menu-api';

interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), { id: '' });

const root = ref<HTMLElement | null>(null);

let menu: MenuApi | null = null;

const popup = (options: MenuOptions, items: MenuItem[]): void => menu?.popup(options, items);
const computeMenuWidth = (): void => menu?.computeMenuWidth();
const close = (): void => menu?.close();
const clear = (): HTMLElement | undefined => menu?.clear();
const createItem = (item: MenuItem): HTMLElement | undefined => menu?.createItem(item);
const select = (element: HTMLElement): void => menu?.select(element);
const unselect = (): void => menu?.unselect();
const reselect = (offset: number): void => menu?.reselect(offset);
const popupSubmenu = (delay: number): void => menu?.popupSubmenu(delay);
const closeSubmenu = (delay: number): void => menu?.closeSubmenu(delay);

defineExpose({
	popup,
	computeMenuWidth,
	close,
	clear,
	createItem,
	select,
	unselect,
	reselect,
	popupSubmenu,
	closeSubmenu,
	root
});

onMounted(() => {
	const el = root.value;
	if (!el) return;
	menu = createMenuApi(el, { host: true });
});

onBeforeUnmount(() => {
	menu?.close();
	menu = null;
});
</script>

<template>
	<div ref="root" class="menu-list" :id="props.id" />
</template>

<style module lang="scss">
:global(:where(.menu-list)) {
	display: block;
	position: fixed;
	padding: 4px 0;
	line-height: 16px;
	background-color: var(--ym-color-popup-bg);
	outline: 1px solid var(--ym-color-input-border);
	overflow: hidden;
	pointer-events: auto;
}

:global(:where(.menu-item)) {
	display: block;
	position: relative;
	margin: 0;
	padding: 4px 0;
	height: 24px;
	pointer-events: auto;
}

:global(:where(.menu-item.selected)) {
	color: var(--ym-color-on-primary);
	background-color: var(--ym-color-selected);
}

:global(:where(.menu-item.disabled)) {
	color: var(--ym-color-text-disabled);
	background-color: transparent;
}

:global(:where(.menu-checked)) {
	position: absolute;
	left: 4px;
	width: 16px;
	height: 16px;
	text-align: center;
	font-size: 1.2em;
	font-weight: bold;
	pointer-events: none;
}

:global(:where(.menu-label)) {
	position: absolute;
	left: 24px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
	pointer-events: none;
}

:global(:where(.menu-accelerator)) {
	position: absolute;
	right: 24px;
	font-family: var(--font-family-accelerator);
	color: var(--text-color-disabled);
	pointer-events: none;
}

:global(:where(.selected > .menu-accelerator)) {
	color: var(--ym-color-text-accelerator-selected);
}

:global(:where(.menu-sub-mark)) {
	position: absolute;
	right: 10px;
	pointer-events: none;
}

:global(:where(.menu-separator)) {
	display: block;
	position: relative;
	margin: 4px 0;
	left: 10px;
	width: calc(100% - 20px);
	height: 1px;
	background-color: var(--menu-separator-background);
	border: none;
	pointer-events: none;
}

:global(:where(.menu-item.id)) {
	color: var(--text-color-disabled);
}

:global(:where(.menu-item.id.selected)) {
	color: var(--text-color-accelerator-selected);
}

:global(:where(.menu-item.id > .menu-label)) {
	width: 100px;
	overflow: visible;
}

:global(:where(.menu-icon.color-icon)) {
	position: absolute;
	left: 4px;
	margin: 2px;
	width: 12px;
	height: 12px;
	border: var(--node-icon-border);
	pointer-events: none;
}

:global(.menu-icon.color-icon.transparent::before) {
	content: '';
	position: absolute;
	top: 4px;
	width: 10px;
	height: 2px;
	background-color: var(--ym-color-invalid);
	transform-origin: center;
	transform: rotate(-45deg);
}
</style>
