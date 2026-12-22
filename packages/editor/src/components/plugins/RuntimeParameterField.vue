<template>
	<div class="runtime-parameter-field">
		<span class="runtime-parameter-label">{{ descriptor.title }}</span>
		<input
			v-if="descriptor.kind === 'string' || descriptor.kind === 'color'"
			class="runtime-parameter-input"
			:class="{ 'runtime-parameter-color': descriptor.kind === 'color' }"
			type="text"
			:value="String(modelValue ?? '')"
			:placeholder="descriptor.placeholder"
			:readonly="descriptor.readonly"
			@input="emitText($event)"
		/>
		<input
			v-else-if="descriptor.kind === 'number'"
			class="runtime-parameter-input"
			type="number"
			:value="numericValue"
			:min="descriptor.minimum"
			:max="descriptor.maximum"
			:step="descriptor.step"
			:readonly="descriptor.readonly"
			@input="emitNumber($event)"
		/>
		<input
			v-else-if="descriptor.kind === 'boolean'"
			type="checkbox"
			:checked="Boolean(modelValue ?? descriptor.default)"
			:disabled="descriptor.readonly"
			@change="emitBoolean($event)"
		/>
		<select
			v-else-if="descriptor.kind === 'select'"
			class="runtime-parameter-input"
			:value="String(modelValue ?? descriptor.default ?? '')"
			:disabled="descriptor.readonly"
			@change="emitOption($event)"
		>
			<option
				v-for="option in descriptor.options ?? []"
				:key="String(option.value)"
				:value="String(option.value)"
			>
				{{ option.label ?? String(option.value) }}
			</option>
		</select>
		<template v-else-if="fieldComponent !== undefined">
			<PluginFieldRenderer
				:component="fieldComponent"
				:model-value="modelValue ?? descriptor.default"
				@update:model-value="emit('update:modelValue', $event)"
			/>
		</template>
		<textarea
			v-else
			class="runtime-parameter-input"
			rows="2"
			:value="formatValue(modelValue ?? descriptor.default)"
			:readonly="descriptor.readonly"
			@change="emitJson($event)"
		></textarea>
		<span v-if="descriptor.description" class="runtime-parameter-desc">
			{{ descriptor.description }}
		</span>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PluginFieldRenderer from '@app/components/plugins/PluginFieldRenderer.vue';
import type { RuntimeFieldDescriptor } from '@app/plugins/runtime-plugin-adapter';

const props = defineProps<{
	descriptor: RuntimeFieldDescriptor;
	modelValue: unknown;
	fieldComponent?: unknown;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const numericValue = computed(() => {
	const value = props.modelValue ?? props.descriptor.default;
	return typeof value === 'number' ? value : '';
});

function emitText(event: Event): void {
	emit('update:modelValue', (event.target as HTMLInputElement).value);
}

function emitNumber(event: Event): void {
	const raw = (event.target as HTMLInputElement).value;
	emit('update:modelValue', raw === '' ? undefined : Number(raw));
}

function emitBoolean(event: Event): void {
	emit('update:modelValue', (event.target as HTMLInputElement).checked);
}

function emitOption(event: Event): void {
	const raw = (event.target as HTMLSelectElement).value;
	const match = (props.descriptor.options ?? []).find((option) => String(option.value) === raw);
	emit('update:modelValue', match ? match.value : raw);
}

function formatValue(value: unknown): string {
	try {
		return JSON.stringify(value ?? null, null, 2);
	} catch {
		return String(value ?? '');
	}
}

function emitJson(event: Event): void {
	const raw = (event.target as HTMLTextAreaElement).value;
	try {
		emit('update:modelValue', raw.trim() === '' ? undefined : JSON.parse(raw));
	} catch {
		emit('update:modelValue', raw);
	}
}
</script>
