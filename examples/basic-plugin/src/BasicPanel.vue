<template>
	<div class="basic-panel">
		<div class="basic-panel-message">{{ basicState.message }}</div>
		<button type="button" class="basic-panel-button" @click="onGreet">Say Hello</button>
	</div>
</template>

<script setup lang="ts">
import { basicState } from './state';

async function onGreet(): Promise<void> {
	await basicState.greet?.();
}
</script>

<style scoped>
.basic-panel {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 16px;
	color: var(--ym-color-text, #ddd);
}

.basic-panel-message {
	font-size: 16px;
	font-weight: 600;
	overflow-wrap: anywhere;
}

.basic-panel-button {
	align-self: flex-start;
	padding: 4px 10px;
	border: 1px solid var(--ym-color-border, #555);
	border-radius: var(--ym-radius-md, 4px);
	background-color: var(--ym-color-input-bg, #333);
	color: var(--ym-color-text, #ddd);
	font-size: 12px;
	cursor: pointer;
}

.basic-panel-button:hover {
	background-color: var(--ym-color-surface-hover, #3a3a3a);
}
</style>
