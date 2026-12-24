<template>
	<div class="builtin-inspector-section">
		<div class="builtin-inspector-section-body">
			{{ t('components.extensions.inspector-body') }}
		</div>
		<div v-if="info" class="builtin-inspector-section-meta">
			Plugin API {{ info.pluginApi }} · Core {{ info.core }}
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { builtinBridge } from '@app/plugins/builtin-bridge';

const { t } = useI18n();
const info = computed(() => builtinBridge.info);
</script>

<style lang="scss" scoped>
.builtin-inspector-section {
	padding: 2px 0;
	font-size: 12px;
	color: var(--ym-color-text, #ddd);

	.builtin-inspector-section-body {
		line-height: 1.5;
	}

	.builtin-inspector-section-meta {
		margin-top: 2px;
		font-size: 11px;
		font-family: var(--ym-font-mono, monospace);
		color: var(--ym-color-text-unit, #999);
	}
}
</style>
