<template>
	<div class="demo-tone">
		<select v-model="tone" class="demo-tone-select">
			<option value="plain">plain</option>
			<option value="warm">warm</option>
			<option value="cool">cool</option>
		</select>
		<span class="demo-tone-preview" :class="`tone-${tone}`">{{ tone }}</span>
	</div>
</template>

<script setup lang="ts">
const tone = defineModel<string>({ default: 'plain' });
</script>

<style lang="scss">
.demo-tone {
	display: flex;
	align-items: center;
	gap: 8px;

	.demo-tone-select {
		padding: 2px 6px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #333);
		color: var(--ym-color-text, #ddd);
	}

	.demo-tone-preview {
		font-size: 12px;

		&.tone-warm {
			color: #e8a33d;
		}

		&.tone-cool {
			color: #4a90d9;
		}
	}
}
</style>
