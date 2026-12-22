<template>
	<div class="runtime-plugins-panel">
		<p class="runtime-hint">{{ t('components.extensions.runtime-hint') }}</p>

		<div class="runtime-section-title">
			{{ t('components.extensions.runtime-project-plugins') }}
		</div>
		<p v-if="projectRuntimePlugins.length === 0" class="runtime-hint">
			{{ t('components.extensions.runtime-project-empty') }}
		</p>
		<div v-else class="runtime-plugin-list">
			<div
				v-for="plugin in projectRuntimePlugins"
				:key="plugin.id"
				class="runtime-plugin-card"
			>
				<div class="runtime-plugin-head">
					<span class="runtime-plugin-title">{{ plugin.title ?? plugin.id }}</span>
					<span class="runtime-plugin-meta">{{ plugin.id }}</span>
					<span v-if="plugin.version" class="runtime-plugin-meta"
						>v{{ plugin.version }}</span
					>
					<span
						v-if="plugin.enabled === false"
						class="runtime-plugin-meta runtime-plugin-disabled"
					>
						{{ t('components.extensions.runtime-plugin-disabled') }}
					</span>
				</div>
				<p v-if="plugin.description" class="runtime-plugin-desc">
					{{ plugin.description }}
				</p>
				<div v-if="(plugin.parameters ?? []).length > 0" class="runtime-parameter-list">
					<RuntimeParameterField
						v-for="descriptor in descriptorsOf(plugin)"
						:key="descriptor.key"
						:descriptor="descriptor"
						:model-value="parameterValue(plugin.id, descriptor)"
						:field-component="componentFor(descriptor)"
						@update:model-value="setParameterValue(plugin.id, descriptor.key, $event)"
					/>
				</div>
			</div>
		</div>

		<template v-if="runtimeRegistryState.plugins.length > 0">
			<div class="runtime-section-title">
				{{ t('components.extensions.runtime-registry-plugins') }}
			</div>
			<div class="runtime-plugin-list">
				<div
					v-for="plugin in runtimeRegistryState.plugins"
					:key="plugin.id"
					class="runtime-plugin-card"
				>
					<div class="runtime-plugin-head">
						<span class="runtime-plugin-title">{{ plugin.title ?? plugin.id }}</span>
						<span class="runtime-plugin-meta">{{ plugin.id }}</span>
					</div>
					<p v-if="plugin.description" class="runtime-plugin-desc">
						{{ plugin.description }}
					</p>
				</div>
			</div>
		</template>

		<template v-if="runtimeRegistryState.commands.length > 0">
			<div class="runtime-section-title">
				{{ t('components.extensions.runtime-commands') }}
			</div>
			<ul class="runtime-command-list">
				<li
					v-for="command in runtimeRegistryState.commands"
					:key="command.id"
					class="runtime-command-row"
				>
					<div class="runtime-command-main">
						<div class="runtime-plugin-title">{{ command.title ?? command.id }}</div>
						<div class="runtime-plugin-meta">
							{{ command.id }} ·
							{{ plugins[command.pluginId ?? ''] ?? command.pluginId }}
						</div>
					</div>
					<button
						type="button"
						class="runtime-run-button"
						:disabled="runningCommand === command.id"
						@click="runRuntimeCommand(command)"
					>
						{{
							runningCommand === command.id
								? t('components.extensions.runtime-running')
								: t('components.extensions.runtime-run')
						}}
					</button>
				</li>
			</ul>
			<pre v-if="commandOutput" class="runtime-command-output">{{ commandOutput }}</pre>
		</template>

		<template v-if="runtimeRegistryState.systems.length > 0">
			<div class="runtime-section-title">
				{{ t('components.extensions.runtime-systems') }}
			</div>
			<ul class="runtime-system-list">
				<li
					v-for="system in runtimeRegistryState.systems"
					:key="system.id"
					class="runtime-system-row"
				>
					<span class="runtime-plugin-title">{{ system.title ?? system.id }}</span>
					<span class="runtime-plugin-meta">{{ system.id }}</span>
				</li>
			</ul>
		</template>
	</div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RuntimeCommandSchema, RuntimePluginSchema } from '@yami/plugin-sdk';
import type { Disposable } from '@yami/plugin-sdk';
import type { PluginHost } from '@yami/plugin-host';
import RuntimeParameterField from '@app/components/plugins/RuntimeParameterField.vue';
import { Toast } from '@app/components/toast';
import { ensureEditorPluginHost } from '@app/plugins/editor-plugin-host';
import {
	executeRuntimeCommand,
	projectRuntimePlugins,
	runtimeRegistryState
} from '@app/plugins/runtime-bridge';
import {
	parameterToFieldDescriptor,
	type RuntimeFieldDescriptor
} from '@app/plugins/runtime-plugin-adapter';

const { t } = useI18n();
const host = shallowRef<PluginHost | null>(null);
const plugins = reactive<Record<string, string>>({});
const values = reactive<Record<string, Record<string, unknown>>>({});
const runningCommand = ref('');
const commandOutput = ref('');
const fieldComponents = shallowRef<Array<{ type: string; component: unknown; pluginId: string }>>(
	[]
);
let registrySubscription: Disposable | null = null;
let hostSubscription: Disposable | null = null;
let disposed = false;

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function descriptorsOf(plugin: RuntimePluginSchema): RuntimeFieldDescriptor[] {
	return (plugin.parameters ?? []).map(parameterToFieldDescriptor);
}

function parameterValue(pluginId: string, descriptor: RuntimeFieldDescriptor): unknown {
	const stored = values[pluginId];
	if (stored && descriptor.key in stored) return stored[descriptor.key];
	return descriptor.default;
}

function setParameterValue(pluginId: string, key: string, value: unknown): void {
	const stored = (values[pluginId] ??= {});
	stored[key] = value;
}

function componentFor(descriptor: RuntimeFieldDescriptor): unknown {
	if (!descriptor.fieldType) return undefined;
	return fieldComponents.value.find((entry) => entry.type === descriptor.fieldType)?.component;
}

function refresh(): void {
	const current = host.value;
	if (!current) return;
	for (const plugin of current.list()) plugins[plugin.id] = plugin.displayName;
	fieldComponents.value = current.registry
		.list('inspector.fields')
		.filter((record) => record.contribution.component !== undefined)
		.map((record) => ({
			type: record.contribution.type,
			component: record.contribution.component,
			pluginId: record.pluginId
		}));
}

async function runRuntimeCommand(command: RuntimeCommandSchema): Promise<void> {
	const current = host.value;
	if (!current || runningCommand.value) return;
	runningCommand.value = command.id;
	commandOutput.value = '';
	try {
		const result = await executeRuntimeCommand(current, command);
		commandOutput.value =
			result === undefined
				? t('components.extensions.command-done')
				: typeof result === 'string'
					? result
					: JSON.stringify(result, null, 2);
	} catch (error) {
		commandOutput.value = messageOf(error);
		Toast.error(messageOf(error));
	} finally {
		runningCommand.value = '';
		refresh();
	}
}

watch(
	projectRuntimePlugins,
	(next) => {
		for (const plugin of next) {
			const stored = (values[plugin.id] ??= {});
			for (const parameter of plugin.parameters ?? []) {
				if (!(parameter.key in stored)) {
					stored[parameter.key] =
						plugin.values && parameter.key in plugin.values
							? plugin.values[parameter.key]
							: (parameter.value ?? parameter.default);
				}
			}
		}
	},
	{ immediate: true }
);

onMounted(() => {
	void (async () => {
		try {
			const current = await ensureEditorPluginHost();
			if (disposed) return;
			host.value = current;
			refresh();
			registrySubscription = current.registry.subscribe(refresh);
			hostSubscription = current.subscribe(refresh);
		} catch (error) {
			Toast.error(messageOf(error));
		}
	})();
});

onBeforeUnmount(() => {
	disposed = true;
	registrySubscription?.dispose();
	hostSubscription?.dispose();
});
</script>

<style lang="scss">
.runtime-plugins-panel {
	display: flex;
	flex-direction: column;
	gap: 10px;
	font-size: 12px;
	color: var(--ym-color-text, #ddd);

	.runtime-hint {
		margin: 0;
		color: var(--ym-color-text-unit, #888);
	}

	.runtime-section-title {
		margin-top: 6px;
		font-size: 12px;
		font-weight: 600;
		color: var(--ym-color-text, #ddd);
	}

	.runtime-plugin-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.runtime-plugin-card {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px 10px;
		border: 1px solid var(--ym-color-border, #444);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #1e1e1e);
	}

	.runtime-plugin-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 6px;
	}

	.runtime-plugin-title {
		font-weight: 600;
	}

	.runtime-plugin-meta {
		color: var(--ym-color-text-unit, #888);
	}

	.runtime-plugin-disabled {
		color: var(--ym-color-text-error, #e05a4d);
	}

	.runtime-plugin-desc {
		margin: 0;
		color: var(--ym-color-text-unit, #999);
		line-height: 1.5;
	}

	.runtime-parameter-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.runtime-command-list,
	.runtime-system-list {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.runtime-command-row,
	.runtime-system-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
		border: 1px solid var(--ym-color-border, #444);
		border-radius: var(--ym-radius-md, 4px);
	}

	.runtime-command-main {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.runtime-run-button {
		flex: 0 0 auto;
		padding: 4px 10px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #333);
		color: var(--ym-color-text, #ddd);
		cursor: pointer;
	}

	.runtime-command-output {
		margin: 0;
		padding: 8px 10px;
		border: 1px solid var(--ym-color-border, #444);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #1a1a1a);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
}

.runtime-parameter-field {
	display: flex;
	flex-direction: column;
	gap: 3px;

	.runtime-parameter-label {
		color: var(--ym-color-text-unit, #aaa);
	}

	.runtime-parameter-input {
		box-sizing: border-box;
		padding: 4px 6px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #151515);
		color: var(--ym-color-text, #ddd);
		font-size: 12px;
	}

	.runtime-parameter-desc {
		color: var(--ym-color-text-unit, #888);
		font-size: 11px;
	}
}
</style>
