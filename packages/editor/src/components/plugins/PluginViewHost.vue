<template>
	<div class="plugin-view-host" :data-view-id="viewId">
		<div v-if="disabled" class="plugin-view-placeholder">
			<div class="plugin-view-title">{{ title }}</div>
			<p class="plugin-view-message">{{ t('components.extensions.view-plugin-disabled') }}</p>
			<button type="button" class="plugin-view-button" @click="onEnable">
				{{ t('components.extensions.enable') }}
			</button>
		</div>
		<div v-else-if="error" class="plugin-view-placeholder">
			<div class="plugin-view-title">{{ title }}</div>
			<p class="plugin-view-message error">{{ error }}</p>
			<button v-if="!enabled" type="button" class="plugin-view-button" @click="onEnable">
				{{ t('components.extensions.enable') }}
			</button>
		</div>
		<PluginComponentHost v-else-if="component !== undefined" :component="component" />
		<div v-else class="plugin-view-placeholder">
			<div class="plugin-view-title">{{ title }}</div>
			<p class="plugin-view-message">{{ t('components.extensions.view-loading') }}</p>
		</div>
	</div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Disposable } from '@yami/plugin-sdk';
import type { PluginHost } from '@yami/plugin-host';
import PluginComponentHost from '@app/components/plugins/PluginComponentHost.vue';
import { ensureEditorPluginHost } from '@app/plugins/editor-plugin-host';

const props = defineProps<{ viewId: string; pluginId: string }>();
const { t } = useI18n();

const host = shallowRef<PluginHost | null>(null);
const title = ref(props.viewId);
const component = shallowRef<unknown>(undefined);
const enabled = ref(true);
const disabled = ref(false);
const error = ref('');
let registrySubscription: Disposable | null = null;
let hostSubscription: Disposable | null = null;
let disposed = false;
let pendingActivate = false;

function messageOf(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

function refresh(): void {
	const current = host.value;
	if (!current) return;
	const record = current.registry.get('views', props.viewId);
	title.value = record?.contribution.title ?? title.value;
	component.value = record?.contribution.component;
	const snapshot = current.get(props.pluginId);
	if (!snapshot) {
		disabled.value = false;
		enabled.value = false;
		error.value = t('components.extensions.view-plugin-missing');
		return;
	}
	enabled.value = snapshot.enabled;
	disabled.value = !snapshot.enabled;
	error.value = snapshot.state === 'failed' && snapshot.error ? snapshot.error : '';
	if (snapshot.enabled && snapshot.state === 'inactive' && !pendingActivate) {
		void activate();
	}
}

async function activate(): Promise<void> {
	const current = host.value;
	if (!current || pendingActivate) return;
	pendingActivate = true;
	try {
		await current.activate(props.pluginId);
	} catch (err) {
		error.value = messageOf(err);
	} finally {
		pendingActivate = false;
		refresh();
	}
}

async function onEnable(): Promise<void> {
	const current = host.value;
	if (!current) return;
	try {
		await current.setEnabled(props.pluginId, true);
		await current.activate(props.pluginId);
	} catch (err) {
		error.value = messageOf(err);
	}
	refresh();
}

onMounted(() => {
	void (async () => {
		try {
			const current = await ensureEditorPluginHost();
			if (disposed) return;
			host.value = current;
			registrySubscription = current.registry.subscribe(refresh);
			hostSubscription = current.subscribe(refresh);
			refresh();
		} catch (err) {
			error.value = messageOf(err);
		}
	})();
});

onBeforeUnmount(() => {
	disposed = true;
	registrySubscription?.dispose();
	hostSubscription?.dispose();
});
</script>

<style lang="scss" scoped>
.plugin-view-host {
	position: relative;
	width: 100%;
	height: 100%;
	min-height: 0;

	button {
		position: static;
		width: auto;
		height: auto;
		font-family: inherit;
	}
}

.plugin-view-placeholder {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	box-sizing: border-box;
	height: 100%;
	padding: 16px;
	text-align: center;
	color: var(--ym-color-text-unit, #999);

	.plugin-view-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--ym-color-text, #ddd);
	}

	.plugin-view-message {
		margin: 0;
		font-size: 12px;
		line-height: 1.5;

		&.error {
			color: var(--ym-color-text-error, #e05a4d);
		}
	}

	.plugin-view-button {
		padding: 4px 10px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #333);
		color: var(--ym-color-text, #ddd);
		font-size: 12px;
		cursor: pointer;

		&:hover {
			background-color: var(--ym-color-surface-hover, #3a3a3a);
		}
	}
}
</style>
