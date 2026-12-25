<template>
	<div class="param-list-control">
		<ParamList
			ref="listRef"
			:model-value="normalizedValue"
			@update:model-value="emit('update:modelValue', $event)"
		/>
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import ParamList from '@app/components/common/ParamList.vue';
import { ParamKeyValueBind } from '@app/commands/param-list';

const props = defineProps<{ modelValue?: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const listRef = ref<InstanceType<typeof ParamList> | null>(null);
const normalizedValue = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []));
let bound = false;

onMounted(() => {
	listRef.value?.bind?.(ParamKeyValueBind);
	listRef.value?.write?.(normalizedValue.value);
	bound = true;
});

watch(normalizedValue, (value) => {
	if (bound) listRef.value?.write?.(value);
});
</script>

<style lang="scss" scoped>
.param-list-control {
	height: 102px;
}
</style>
