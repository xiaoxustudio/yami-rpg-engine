<template>
	<div v-if="sections.length > 0" class="yami-inspector-sections">
		<div
			v-for="section in sections"
			:key="section.id"
			class="yami-inspector-section"
			:data-section-id="section.id"
		>
			<div class="yami-inspector-section-title">{{ section.title }}</div>
			<PluginComponentHost :component="section.component" />
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PluginComponentHost from '@app/components/plugins/PluginComponentHost.vue';
import { activeInspectorType, visibleInspectorSections } from '@app/plugins/inspector-bridge';

const sections = computed(() => visibleInspectorSections(activeInspectorType.value));
</script>

<style lang="scss">
#inspector.has-plugin-sections #inspector-page-manager {
	bottom: 172px;
}

#inspector .yami-inspector-sections {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	z-index: 2;
	box-sizing: border-box;
	max-height: 172px;
	padding: 4px 8px;
	overflow-y: auto;
	background-color: var(--window-background, #202020);
	border-top: 1px solid var(--ym-color-border, #444);

	button {
		position: static;
		width: auto;
		height: auto;
		font-family: inherit;
	}

	.yami-inspector-section + .yami-inspector-section {
		margin-top: 6px;
		padding-top: 6px;
		border-top: 1px solid var(--ym-color-border, #333);
	}

	.yami-inspector-section-title {
		margin-bottom: 2px;
		font-size: 11px;
		font-weight: 600;
		color: var(--ym-color-text-unit, #999);
	}
}
</style>
