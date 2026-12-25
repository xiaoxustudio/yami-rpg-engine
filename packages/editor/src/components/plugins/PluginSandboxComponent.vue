<template>
	<div ref="root" class="plugin-sandbox-component" :data-yami-sandbox-mount="mountId">
		<span v-if="error" class="plugin-component-error">{{ error }}</span>
	</div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { SandboxComponentMarker } from '@app/plugins/sandbox/protocol.ts';
import {
	mountSandboxComponent,
	unmountSandboxComponent,
	updateSandboxComponentProps
} from '@app/plugins/sandbox-host';

const props = defineProps<{
	marker: SandboxComponentMarker;
	componentProps?: Record<string, unknown>;
}>();
const emit = defineEmits<{ update: [value: unknown] }>();

const mountId = `${props.marker.pluginId}:${crypto.randomUUID()}`;
const root = ref<HTMLElement | null>(null);
const mounted = ref(false);
const error = ref('');
let stopped = false;

function messageOf(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

async function waitUntilConnected(): Promise<boolean> {
	await nextTick();
	if (stopped) return false;
	if (root.value?.isConnected) return true;
	await new Promise((resolve) => setTimeout(resolve, 16));
	return waitUntilConnected();
}

onMounted(() => {
	void (async () => {
		try {
			if (!(await waitUntilConnected())) return;
			await mountSandboxComponent({
				pluginId: props.marker.pluginId,
				point: props.marker.point,
				id: props.marker.id,
				mountId,
				props: props.componentProps ?? {},
				onUpdate: (value) => emit('update', value)
			});
			mounted.value = true;
		} catch (err) {
			error.value = messageOf(err);
		}
	})();
});

watch(
	() => props.componentProps,
	(next) => {
		if (!mounted.value) return;
		updateSandboxComponentProps(mountId, next ?? {});
	},
	{ deep: true }
);

onBeforeUnmount(() => {
	stopped = true;
	unmountSandboxComponent(mountId);
});
</script>
