<template>
	<PluginSandboxComponent
		v-if="sandboxMarker"
		:marker="sandboxMarker"
		:component-props="{ modelValue }"
		@update="onUpdate"
	/>
	<component
		:is="resolved"
		v-else-if="resolved"
		:model-value="modelValue"
		@update:model-value="onUpdate"
	/>
	<span v-else-if="error" class="plugin-component-error">{{ error }}</span>
</template>

<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, ref, shallowRef, watch, type Component } from 'vue';
import PluginSandboxComponent from '@app/components/plugins/PluginSandboxComponent.vue';
import { isSandboxComponentMarker } from '@app/plugins/sandbox/marker';

const props = defineProps<{ component: unknown; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();
const resolved = shallowRef<Component | null>(null);
const error = ref('');
const sandboxMarker = computed(() =>
	isSandboxComponentMarker(props.component) ? props.component : null
);
let token = 0;

async function resolve(input: unknown): Promise<void> {
	const current = ++token;
	resolved.value = null;
	error.value = '';
	if (isSandboxComponentMarker(input)) return;
	try {
		const loaded = typeof input === 'function' ? await (input as () => unknown)() : input;
		if (current !== token) return;
		let candidate: unknown = loaded;
		if (loaded && typeof loaded === 'object') {
			const module = loaded as { default?: unknown };
			candidate = module.default ?? loaded;
		}
		if (!candidate || (typeof candidate !== 'object' && typeof candidate !== 'function')) {
			throw new Error('invalid field renderer component');
		}
		resolved.value = markRaw(candidate as Component);
	} catch (err) {
		if (current !== token) return;
		error.value = err instanceof Error ? err.message : String(err);
	}
}

function onUpdate(value: unknown): void {
	emit('update:modelValue', value);
}

watch(
	() => props.component,
	(value) => {
		void resolve(value);
	},
	{ immediate: true }
);

onBeforeUnmount(() => {
	token++;
});
</script>
