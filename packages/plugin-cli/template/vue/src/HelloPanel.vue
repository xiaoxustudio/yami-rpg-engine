<template>
	<div class="hello-panel">
		<h2>{{ title }}</h2>
		<p>{{ description }}</p>
		<button type="button" @click="count += 1">clicked {{ count }}</button>
	</div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

const title = ref('__PLUGIN_NAME__');
const description = ref('__PLUGIN_DESCRIPTION__');
const count = ref(0);
</script>

<style scoped>
.hello-panel {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 16px;
	color: var(--ym-color-text, #ddd);
}

.hello-panel h2,
.hello-panel p {
	margin: 0;
}
</style>
