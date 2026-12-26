<template>
	<span class="plugin-icon" :title="resolved?.title">
		<img v-if="src" :src="src" alt="" class="plugin-icon-image" />
		<span v-else class="plugin-icon-glyph">{{ glyph }}</span>
	</span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { resolvePluginIcon } from '@app/plugins/icon-bridge';

const props = defineProps<{ iconId: string }>();
const resolved = computed(() => resolvePluginIcon(props.iconId));
const src = computed(() => {
	const svg = resolved.value?.svg;
	if (typeof svg !== 'string' || svg.length === 0) return '';
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});
const glyph = computed(() => resolved.value?.glyph ?? resolved.value?.title ?? props.iconId);
</script>

<style lang="scss" scoped>
.plugin-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: 0 0 auto;
	min-width: 12px;

	.plugin-icon-image {
		width: 12px;
		height: 12px;
		object-fit: contain;
	}

	.plugin-icon-glyph {
		line-height: 1;
	}
}
</style>
