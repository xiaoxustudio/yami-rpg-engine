<template>
	<select v-model="accent" class="builtin-accent-field">
		<option value="amber">amber</option>
		<option value="ocean">ocean</option>
		<option value="rose">rose</option>
	</select>
</template>

<script setup lang="ts">
const accent = defineModel<string>({ default: 'amber' });
</script>

<style lang="scss" scoped>
.builtin-accent-field {
	width: 100%;
	padding: 3px 6px;
	border: 1px solid var(--ym-color-border, #555);
	border-radius: var(--ym-radius-md, 4px);
	background-color: var(--ym-color-input-bg, #1a1a1a);
	color: var(--ym-color-text, #ddd);
	font-size: 12px;
}
</style>
