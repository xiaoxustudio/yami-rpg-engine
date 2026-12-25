<template>
	<div class="runtime-parameter-field">
		<span class="runtime-parameter-label">{{ descriptor.title }}</span>
		<div
			class="runtime-parameter-control"
			:class="{ 'runtime-parameter-control-inline': descriptor.kind === 'boolean' }"
		>
			<TextBox
				v-if="descriptor.kind === 'string'"
				:id="fieldId"
				:model-value="String(modelValue ?? '')"
				:placeholder="descriptor.placeholder"
				:disabled="descriptor.readonly"
				@update:model-value="emit('update:modelValue', $event)"
			/>
			<ColorBox
				v-else-if="descriptor.kind === 'color'"
				:id="fieldId"
				:model-value="String(modelValue ?? descriptor.default ?? '')"
				:disabled="descriptor.readonly"
				@update:model-value="emit('update:modelValue', $event)"
			/>
			<NumberBox
				v-else-if="descriptor.kind === 'number'"
				:id="fieldId"
				:model-value="numericValue"
				:min="descriptor.minimum ?? -1000000000"
				:max="descriptor.maximum ?? 1000000000"
				:step="descriptor.step ?? 1"
				:decimals="descriptor.decimals ?? 10"
				:disabled="descriptor.readonly"
				@update:model-value="emit('update:modelValue', $event)"
			/>
			<CheckBox
				v-else-if="descriptor.kind === 'boolean'"
				:id="fieldId"
				standard
				:model-value="Boolean(modelValue ?? descriptor.default)"
				:disabled="descriptor.readonly"
				@update:model-value="emit('update:modelValue', $event)"
			/>
			<ParamListControl
				v-else-if="descriptor.kind === 'param-list'"
				:model-value="modelValue ?? descriptor.default ?? []"
				@update:model-value="emit('update:modelValue', $event)"
			/>
			<SelectBox
				v-else-if="descriptor.kind === 'select'"
				:id="fieldId"
				:model-value="selectValue"
				:items="selectItems"
				:disabled="descriptor.readonly"
				@update:model-value="emit('update:modelValue', $event)"
			/>
			<template v-else-if="fieldComponent !== undefined">
				<PluginFieldRenderer
					:component="fieldComponent"
					:model-value="modelValue ?? descriptor.default"
					@update:model-value="emit('update:modelValue', $event)"
				/>
			</template>
			<TextArea
				v-else
				:id="fieldId"
				:model-value="formatValue(modelValue ?? descriptor.default)"
				:disabled="descriptor.readonly"
				@update:model-value="emitJson"
			/>
		</div>
		<span v-if="descriptor.description" class="runtime-parameter-desc">
			{{ descriptor.description }}
		</span>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import CheckBox from '@app/components/common/CheckBox.vue';
import ColorBox from '@app/components/common/ColorBox.vue';
import NumberBox from '@app/components/common/NumberBox.vue';
import ParamListControl from '@app/components/common/ParamListControl.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import TextArea from '@app/components/common/TextArea.vue';
import TextBox from '@app/components/common/TextBox.vue';
import PluginFieldRenderer from '@app/components/plugins/PluginFieldRenderer.vue';
import type { RuntimeFieldDescriptor } from '@app/plugins/runtime-plugin-adapter';

const props = defineProps<{
	descriptor: RuntimeFieldDescriptor;
	modelValue: unknown;
	fieldComponent?: unknown;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const fieldId = computed(() => `runtime-parameter-${props.descriptor.key}`);

const numericValue = computed(() => {
	const value = props.modelValue ?? props.descriptor.default;
	if (typeof value === 'number') return value;
	if (typeof value === 'string' && value.trim() !== '') {
		const number = Number(value);
		if (Number.isFinite(number)) return number;
	}
	return 0;
});

const selectItems = computed(() =>
	(props.descriptor.options ?? []).map((option) => ({
		name: option.label ?? String(option.value),
		value: option.value
	}))
);

const selectValue = computed(() => {
	const value = props.modelValue ?? props.descriptor.default;
	const match = (props.descriptor.options ?? []).find(
		(option) => Object.is(option.value, value) || String(option.value) === String(value)
	);
	return match ? match.value : value;
});

function formatValue(value: unknown): string {
	try {
		return JSON.stringify(value ?? null, null, 2);
	} catch {
		return String(value ?? '');
	}
}

function emitJson(raw: string): void {
	if (raw.trim() === '') {
		emit('update:modelValue', undefined);
		return;
	}
	try {
		emit('update:modelValue', JSON.parse(raw));
	} catch {
		emit('update:modelValue', raw);
	}
}
</script>
