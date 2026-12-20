<script setup lang="ts">
import YMWindowFrame from '@ui-kit/components/business/YMWindowFrame/YMWindowFrame.vue';
import YMTitleBar from '@ui-kit/components/business/YMTitleBar/YMTitleBar.vue';
import YMStringVar from '@ui-kit/components/basic/YMStringVar/YMStringVar.vue';

interface Props {
	keyValue?: string | { key: string };
	value?: string | { key: string };
	keyLabel?: string;
	valueLabel?: string;
	title?: string;
	confirmLabel?: string;
	cancelLabel?: string;
}

const props = withDefaults(defineProps<Props>(), {
	keyValue: '',
	value: '',
	keyLabel: '',
	valueLabel: '',
	title: '',
	confirmLabel: 'Confirm',
	cancelLabel: 'Cancel'
});

const emit = defineEmits<{
	'update:keyValue': [value: string];
	'update:value': [value: string];
	confirm: [];
	closed: [];
}>();
</script>

<template>
	<YMWindowFrame
		id="request-keyValue"
		:confirm-label="props.confirmLabel"
		:cancel-label="props.cancelLabel"
		@closed="emit('closed')"
		@confirm="emit('confirm')"
	>
		<template #title>
			<YMTitleBar>
				{{ props.title }}
				<div class="close" />
			</YMTitleBar>
		</template>
		<div class="grid-box">
			<div class="text">{{ props.keyLabel }}</div>
			<YMStringVar
				id="request-keyValue-key"
				v-focus
				:model-value="props.keyValue"
				@update:model-value="emit('update:keyValue', String($event))"
			/>
			<div class="text">{{ props.valueLabel }}</div>
			<YMStringVar
				id="request-keyValue-value"
				:model-value="props.value"
				@update:model-value="emit('update:value', String($event))"
			/>
		</div>
	</YMWindowFrame>
</template>

<style module lang="scss">
:global(#request-keyValue) {
	width: 324px;
	height: 120px;
}
</style>
