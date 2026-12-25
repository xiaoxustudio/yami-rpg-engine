<template>
	<YMSelectBox
		class="builtin-accent-field"
		:model-value="accent"
		:items="items"
		@update:model-value="onUpdate"
	/>
</template>

<script setup lang="ts">
import { YMSelectBox } from '@yami/ui-kit';

const accent = defineModel<string>({ default: 'amber' });

const items = [
	{ name: 'amber', value: 'amber' },
	{ name: 'ocean', value: 'ocean' },
	{ name: 'rose', value: 'rose' }
];

function onUpdate(value: unknown): void {
	if (typeof value === 'string') accent.value = value;
}
</script>

<style lang="scss" scoped>
.builtin-accent-field {
	width: 100%;
}
</style>
