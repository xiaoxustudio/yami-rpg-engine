<script setup lang="ts">
import type { SettingsNavGroup } from './settings-nav-types';

interface Props {
	id?: string;
	groups?: SettingsNavGroup[];
	modelValue?: string;
}

const props = withDefaults(defineProps<Props>(), {
	id: '',
	groups: () => [],
	modelValue: ''
});

const emit = defineEmits<{
	'update:modelValue': [value: string];
	select: [value: string];
}>();

const select = (id: string): void => {
	emit('update:modelValue', id);
	emit('select', id);
};
</script>

<template>
	<nav :id="props.id" class="settings-nav" :class="$style.nav" role="tablist">
		<div v-for="group in props.groups" :key="group.id" :class="$style.group">
			<div v-if="group.label" :class="$style.groupLabel">{{ group.label }}</div>
			<button
				v-for="item in group.items"
				:key="item.id"
				type="button"
				role="tab"
				:data-section="item.id"
				:aria-selected="item.id === props.modelValue"
				:class="[$style.item, item.id === props.modelValue && $style.active]"
				@click="select(item.id)"
			>
				{{ item.label }}
			</button>
		</div>
	</nav>
</template>

<style module lang="scss">
.nav {
	flex: 0 0 210px;
	min-width: 0;
	height: 100%;
	box-sizing: border-box;
	padding: 10px 8px;
	overflow: auto;
	border-right: 1px solid var(--border-color);
	background: var(--window-background);
	user-select: none;
}

.group + .group {
	margin-top: 14px;
}

.groupLabel {
	padding: 6px 10px;
	color: var(--text-color-weak);
	font-size: 11px;
	font-weight: 600;
	letter-spacing: 0.04em;
	text-transform: uppercase;
}

.item {
	display: block;
	width: 100%;
	height: auto;
	min-height: 30px;
	box-sizing: border-box;
	position: relative;
	margin: 0;
	padding: 7px 12px;
	border: 0;
	border-radius: 4px;
	background: transparent;
	box-shadow: none;
	color: var(--text-color);
	font: inherit;
	line-height: 1.4;
	text-align: left;
	cursor: pointer;
	appearance: none;
}

.item:hover {
	background: var(--nav-item-background-hover);
}

.item:active {
	background: var(--nav-item-background-hover);
}

.item:focus {
	border: 0;
	outline: none;
}

.item:focus-visible {
	outline: 1px solid var(--selected-background);
	outline-offset: -1px;
}

.active,
.active:hover,
.active:active {
	color: var(--ym-color-contrast);
	background: var(--selected-background);
}

.active::before {
	content: '';
	position: absolute;
	left: 3px;
	top: 50%;
	width: 3px;
	height: 16px;
	margin-top: -8px;
	border-radius: 2px;
	background: var(--ym-color-contrast);
}
</style>
