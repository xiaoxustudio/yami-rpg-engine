<script setup lang="ts">
interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), { id: '' });
</script>

<template>
	<section :id="props.id" class="settings-content" :class="$style.content">
		<slot />
	</section>
</template>

<style module lang="scss">
.content {
	flex: 1;
	min-width: 0;
	height: 100%;
	box-sizing: border-box;
	padding: 18px 22px 54px;
	overflow: auto;
	background: var(--window-background);
}
</style>
