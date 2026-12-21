<template>
	<div class="demo-panel">
		<div class="demo-panel-message">{{ demoState.message || demoState.labels.loading }}</div>
		<p class="demo-panel-meta">
			Plugin API {{ demoState.info?.pluginApi ?? '-' }} · Editor
			{{ demoState.info?.editor ?? '-' }}
		</p>
		<p class="demo-panel-project">
			{{ demoState.summary?.open ? demoState.summary.name : demoState.labels.noProject }}
		</p>
		<div class="demo-panel-actions">
			<button type="button" class="demo-panel-button" @click="onGreet">
				{{ demoState.labels.greet }}
			</button>
			<button type="button" class="demo-panel-button" @click="onRefresh">
				{{ demoState.labels.refresh }}
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { demoState } from './state';

async function onGreet(): Promise<void> {
	await demoState.greet?.();
}

function onRefresh(): void {
	demoState.refresh?.();
}
</script>

<style lang="scss">
.demo-panel {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 16px;
	color: var(--ym-color-text, #ddd);

	.demo-panel-message {
		font-size: 16px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.demo-panel-meta,
	.demo-panel-project {
		margin: 0;
		font-size: 12px;
		color: var(--ym-color-text-unit, #999);
	}

	.demo-panel-actions {
		display: flex;
		gap: 8px;
	}

	.demo-panel-button {
		padding: 4px 10px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #333);
		color: var(--ym-color-text, #ddd);
		font-size: 12px;
		cursor: pointer;

		&:hover {
			background-color: var(--ym-color-surface-hover, #3a3a3a);
		}
	}
}
</style>
