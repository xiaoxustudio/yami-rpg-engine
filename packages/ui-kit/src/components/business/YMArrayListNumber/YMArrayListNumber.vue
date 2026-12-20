<script setup lang="ts">
import YMWindowFrame from '@ui-kit/components/business/YMWindowFrame/YMWindowFrame.vue';
import YMTitleBar from '@ui-kit/components/business/YMTitleBar/YMTitleBar.vue';
import YMNumberBox from '@ui-kit/components/basic/YMNumberBox/YMNumberBox.vue';

interface Props {
	modelValue?: number;
	title?: string;
}

const props = withDefaults(defineProps<Props>(), {
	modelValue: 0,
	title: ''
});

const emit = defineEmits<{
	'update:modelValue': [value: number];
	confirm: [];
	closed: [];
}>();
</script>

<template>
	<YMWindowFrame id="arrayList-number" @closed="emit('closed')" @confirm="emit('confirm')">
		<template #title>
			<YMTitleBar>
				{{ props.title }}
				<div class="close" />
			</YMTitleBar>
		</template>
		<div class="grid-box">
			<YMNumberBox
				id="arrayList-number-value"
				v-focus
				min="-1000000000"
				max="1000000000"
				decimals="10"
				:model-value="props.modelValue"
				@update:model-value="emit('update:modelValue', $event)"
			/>
		</div>
	</YMWindowFrame>
</template>

<style module lang="scss">
:global(#arrayList-number) {
	width: 300px;
	height: 98px;
}

:global(#arrayList-number-value) {
	position: absolute;
	left: 10px;
	top: 10px;
	width: 280px;
}
</style>
