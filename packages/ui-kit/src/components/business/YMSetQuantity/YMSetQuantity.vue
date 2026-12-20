<script setup lang="ts">
import YMWindowFrame from '@ui-kit/components/business/YMWindowFrame/YMWindowFrame.vue';
import YMTitleBar from '@ui-kit/components/business/YMTitleBar/YMTitleBar.vue';
import YMNumberBox from '@ui-kit/components/basic/YMNumberBox/YMNumberBox.vue';

interface Props {
	modelValue?: number;
	max: number;
	label?: string;
	title?: string;
}

const props = withDefaults(defineProps<Props>(), {
	modelValue: 1,
	label: '',
	title: ''
});

const emit = defineEmits<{
	'update:modelValue': [value: number];
	confirm: [];
	closed: [];
}>();
</script>

<template>
	<YMWindowFrame id="setQuantity" @closed="emit('closed')" @confirm="emit('confirm')">
		<template #title>
			<YMTitleBar>
				{{ props.title }}
				<div class="close" />
			</YMTitleBar>
		</template>
		<div class="grid-box">
			<div class="text">{{ props.label }}</div>
			<YMNumberBox
				id="setQuantity-quantity"
				v-focus
				min="1"
				:max="props.max"
				:model-value="props.modelValue"
				@update:model-value="emit('update:modelValue', $event)"
			/>
		</div>
	</YMWindowFrame>
</template>

<style module lang="scss">
:global(#setQuantity) {
	width: 324px;
	height: 98px;
}
</style>
