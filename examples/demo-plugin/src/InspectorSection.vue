<template>
	<div class="demo-inspector-section">
		<div class="demo-inspector-section-title">{{ demoState.message }}</div>
		<div class="demo-inspector-section-meta">
			Plugin API {{ demoState.info?.pluginApi ?? '-' }} · {{ demoState.labels.refresh }}
		</div>
	</div>
</template>

<script setup lang="ts">
import { demoState } from './state';
</script>

<style lang="scss">
.demo-inspector-section {
	padding: 2px 0;
	font-size: 12px;
	color: var(--ym-color-text, #ddd);

	.demo-inspector-section-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.demo-inspector-section-meta {
		margin-top: 2px;
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
	}
}
</style>
