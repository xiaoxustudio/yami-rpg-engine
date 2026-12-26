<template>
	<div id="runtime-plugins-panel" class="runtime-plugins-panel">
		<p class="runtime-hint">{{ t('components.extensions.runtime-hint') }}</p>

		<div class="runtime-section-title">
			{{ t('components.extensions.runtime-registry-plugins') }}
		</div>
		<p v-if="runtimePlugins.length === 0" class="runtime-hint">
			{{ t('components.extensions.runtime-project-empty') }}
		</p>
		<div v-else class="runtime-plugin-list">
			<div v-for="plugin in runtimePlugins" :key="plugin.id" class="runtime-plugin-card">
				<div class="runtime-plugin-head">
					<CheckBox
						class="runtime-plugin-toggle"
						standard
						:model-value="pluginEnabled(plugin.id)"
						@update:model-value="setPluginEnabled(plugin.id, $event)"
					>
						<span class="runtime-plugin-title">{{ plugin.title ?? plugin.id }}</span>
					</CheckBox>
					<span class="runtime-plugin-meta">{{ plugin.id }}</span>
					<span v-if="plugin.version" class="runtime-plugin-meta"
						>v{{ plugin.version }}</span
					>
					<span
						v-if="!pluginEnabled(plugin.id)"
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

		<template v-if="runtimeCommands.length > 0">
			<div class="runtime-section-title">
				{{ t('components.extensions.runtime-commands') }}
			</div>
			<ul class="runtime-command-list">
				<template v-for="entry in commandEntries" :key="entry.key">
					<li v-if="entry.kind === 'group'" class="runtime-command-group-row">
						<CheckBox
							class="runtime-plugin-toggle"
							standard
							:model-value="groupEnabled(entry.group.id)"
							@update:model-value="setGroupEnabled(entry.group.id, $event)"
						>
							<span class="runtime-plugin-title">{{
								entry.group.title ?? entry.group.id
							}}</span>
						</CheckBox>
						<p v-if="entry.group.description" class="runtime-plugin-desc">
							{{ entry.group.description }}
						</p>
					</li>
					<li v-else class="runtime-command-row">
						<div class="runtime-command-main">
							<CheckBox
								class="runtime-plugin-toggle"
								standard
								:model-value="commandEnabled(entry.command.id)"
								@update:model-value="setCommandEnabled(entry.command.id, $event)"
							>
								<span class="runtime-plugin-title">{{
									entry.command.title ?? entry.command.id
								}}</span>
							</CheckBox>
							<div class="runtime-plugin-meta">
								{{ entry.command.id }} ·
								{{
									plugins[entry.command.pluginId ?? ''] ?? entry.command.pluginId
								}}
							</div>
						</div>
						<YMButton
							v-if="isEditorRuntimeCommand(entry.command)"
							size="sm"
							:disabled="runningCommand === entry.command.id"
							@click="runRuntimeCommand(entry.command)"
						>
							{{
								runningCommand === entry.command.id
									? t('components.extensions.runtime-running')
									: t('components.extensions.runtime-run')
							}}
						</YMButton>
					</li>
				</template>
			</ul>
			<pre v-if="commandOutput" class="runtime-command-output">{{ commandOutput }}</pre>
		</template>

		<template v-if="runtimeScripts.length > 0">
			<div class="runtime-section-title">
				{{ t('components.extensions.runtime-scripts') }}
			</div>
			<ul class="runtime-system-list">
				<li v-for="script in runtimeScripts" :key="script.id" class="runtime-system-row">
					<span class="runtime-plugin-title">{{ script.title ?? script.id }}</span>
					<span class="runtime-plugin-meta">
						{{ script.role ?? 'script' }} · {{ script.id }}
					</span>
				</li>
			</ul>
		</template>

		<template v-if="runtimeSystems.length > 0">
			<div class="runtime-section-title">
				{{ t('components.extensions.runtime-systems') }}
			</div>
			<ul class="runtime-system-list">
				<li v-for="system in runtimeSystems" :key="system.id" class="runtime-system-row">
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
import { computed } from 'vue';
import type { RuntimeCommandSchema, RuntimePluginSchema } from '@open-yami/plugin-sdk';
import type { Disposable } from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';
import { YMButton } from '@open-yami/ui-kit';
import CheckBox from '@app/components/common/CheckBox.vue';
import RuntimeParameterField from '@app/components/plugins/RuntimeParameterField.vue';
import { Toast } from '@app/components/toast';
import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { Command } from '@app/commands/command-object.ts';
import { ensureEditorPluginHost } from '@app/plugins/editor-plugin-host';
import {
	activeRuntimeCommandGroups,
	activeRuntimeCommands,
	activeRuntimePlugins,
	activeRuntimeScripts,
	executeRuntimeCommand,
	isEditorRuntimeCommand,
	matchesRuntimeTemplate,
	runtimeRegistryState,
	runtimeTemplate
} from '@app/plugins/runtime-bridge';
import {
	parameterToFieldDescriptor,
	type RuntimeFieldDescriptor
} from '@app/plugins/runtime-plugin-adapter';

const props = defineProps<{ pluginId?: string }>();
const { t } = useI18n();
const runtimePlugins = computed(() => {
	const pluginId = props.pluginId ?? '';
	return activeRuntimePlugins().filter((plugin) => !pluginId || plugin.pluginId === pluginId);
});
const runtimeCommands = computed(() => {
	const pluginId = props.pluginId ?? '';
	return activeRuntimeCommands().filter((command) => !pluginId || command.pluginId === pluginId);
});
const runtimeCommandGroups = computed(() => {
	const pluginId = props.pluginId ?? '';
	return activeRuntimeCommandGroups().filter((group) => !pluginId || group.pluginId === pluginId);
});
const commandEntries = computed(() => {
	const groups = new Map(runtimeCommandGroups.value.map((group) => [group.id, group]));
	const seen = new Set<string>();
	const entries: Array<
		| { kind: 'group'; key: string; group: (typeof runtimeCommandGroups.value)[number] }
		| { kind: 'command'; key: string; command: (typeof runtimeCommands.value)[number] }
	> = [];
	for (const command of runtimeCommands.value) {
		const group = command.groupId ? groups.get(command.groupId) : undefined;
		if (group && !seen.has(group.id)) {
			seen.add(group.id);
			entries.push({ kind: 'group', key: `group:${group.id}`, group });
		}
		entries.push({ kind: 'command', key: `command:${command.id}`, command });
	}
	return entries;
});
const runtimeScripts = computed(() => {
	const pluginId = props.pluginId ?? '';
	return activeRuntimeScripts().filter((script) => !pluginId || script.pluginId === pluginId);
});
const runtimeSystems = computed(() => {
	const pluginId = props.pluginId ?? '';
	return runtimeRegistryState.systems.filter(
		(system) => matchesRuntimeTemplate(system) && (!pluginId || system.pluginId === pluginId)
	);
});
const currentTemplate = computed(() => runtimeTemplate.value);
const host = shallowRef<PluginHost | null>(null);
const plugins = reactive<Record<string, string>>({});
const values = reactive<Record<string, Record<string, unknown>>>({});
const enabled = reactive<Record<string, boolean>>({});
const commandEnabledState = reactive<Record<string, boolean>>({});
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

const descriptorsOf = (plugin: RuntimePluginSchema): RuntimeFieldDescriptor[] =>
	(plugin.parameters ?? []).map(parameterToFieldDescriptor);

function projectRuntimePlugin(pluginId: string) {
	return Array.isArray(Data.plugins)
		? (
				Data.plugins as Array<{
					id: string;
					enabled?: boolean;
					parameters?: Record<string, unknown>;
				}>
			).find((entry) => entry.id === pluginId)
		: undefined;
}

function projectRuntimeCommand(commandId: string) {
	return Array.isArray(Data.commands)
		? (
				Data.commands as Array<{
					id: string;
					enabled?: boolean;
					alias?: string;
					keywords?: string;
				}>
			).find((entry) => entry.id === commandId)
		: undefined;
}

function ensureProjectRuntimePlugin(pluginId: string) {
	if (!Array.isArray(Data.plugins)) return null;
	let item = projectRuntimePlugin(pluginId);
	if (!item) {
		item = { id: pluginId, enabled: true, parameters: {} };
		(Data.plugins as unknown as Array<unknown>).push(item);
	}
	if (!item.parameters) item.parameters = {};
	return item;
}

function planProjectSave(key: 'plugins' | 'commands'): void {
	const project = (Data.manifest as { project?: Record<string, unknown> } | null)?.project;
	if (project && key in project) File.planToSave!(project[key]);
}

function pluginEnabled(pluginId: string): boolean {
	return enabled[pluginId] ?? true;
}

function setPluginEnabled(pluginId: string, next: boolean): void {
	enabled[pluginId] = next;
	const item = ensureProjectRuntimePlugin(pluginId);
	if (item) {
		item.enabled = next;
		planProjectSave('plugins');
	}
}

function parameterValue(pluginId: string, descriptor: RuntimeFieldDescriptor): unknown {
	const stored = values[pluginId];
	if (stored && descriptor.key in stored) return stored[descriptor.key];
	return descriptor.default;
}

function setParameterValue(pluginId: string, key: string, value: unknown): void {
	const stored = (values[pluginId] ??= {});
	stored[key] = value;
	const item = ensureProjectRuntimePlugin(pluginId);
	if (item) {
		item.parameters![key] = value;
		planProjectSave('plugins');
	}
}

function commandEnabled(commandId: string): boolean {
	return commandEnabledState[commandId] ?? true;
}

function commandsInGroup(groupId: string): typeof runtimeCommands.value {
	return runtimeCommands.value.filter((command) => command.groupId === groupId);
}

function groupEnabled(groupId: string): boolean {
	const commands = commandsInGroup(groupId);
	return commands.length > 0 && commands.every((command) => commandEnabled(command.id));
}

function applyCommandEnabled(commandId: string, next: boolean): void {
	commandEnabledState[commandId] = next;
	if (!Array.isArray(Data.commands)) return;
	let item = projectRuntimeCommand(commandId);
	if (!item) {
		item = { id: commandId, enabled: next, alias: '', keywords: '' };
		(Data.commands as unknown as Array<unknown>).push(item);
	}
	item.enabled = next;
}

function setCommandEnabled(commandId: string, next: boolean): void {
	applyCommandEnabled(commandId, next);
	planProjectSave('commands');
	Command.custom.loadCommandList?.();
}

function setGroupEnabled(groupId: string, next: boolean): void {
	for (const command of commandsInGroup(groupId)) {
		applyCommandEnabled(command.id, next);
	}
	planProjectSave('commands');
	Command.custom.loadCommandList?.();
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
	() => [currentTemplate.value, runtimeProjectPluginsValue(), runtimeProjectCommandsValue()],
	() => {
		for (const plugin of activeRuntimePlugins()) {
			const projectItem = projectRuntimePlugin(plugin.id);
			enabled[plugin.id] = projectItem ? projectItem.enabled !== false : true;
			const stored = (values[plugin.id] ??= {});
			for (const parameter of plugin.parameters ?? []) {
				if (!(parameter.key in stored)) {
					stored[parameter.key] =
						projectItem?.parameters?.[parameter.key] ??
						(plugin.values && parameter.key in plugin.values
							? plugin.values[parameter.key]
							: (parameter.value ?? parameter.default));
				}
			}
		}
		for (const command of activeRuntimeCommands()) {
			const projectItem = projectRuntimeCommand(command.id);
			commandEnabledState[command.id] = projectItem ? projectItem.enabled !== false : true;
		}
	},
	{ immediate: true }
);

function runtimeProjectPluginsValue(): number {
	return runtimeRegistryState.plugins.length;
}

function runtimeProjectCommandsValue(): number {
	return runtimeRegistryState.commands.length;
}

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
#runtime-plugins-panel {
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

	.runtime-plugin-toggle {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		cursor: pointer;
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
	.runtime-command-group-row,
	.runtime-system-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
		border: 1px solid var(--ym-color-border, #444);
		border-radius: var(--ym-radius-md, 4px);
	}

	.runtime-command-group-row {
		flex-direction: column;
		align-items: stretch;
		gap: 2px;
		padding: 4px 2px 0;
		border: none;
	}

	.runtime-command-main {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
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

#runtime-plugins-panel .runtime-parameter-field {
	display: flex;
	flex-direction: column;
	gap: 3px;

	.runtime-parameter-label {
		color: var(--ym-color-text-unit, #aaa);
	}

	.runtime-parameter-control {
		display: flex;
		align-items: center;
		min-width: 0;
		width: 100%;

		> * {
			flex: 1 1 auto;
			min-width: 0;
			width: 100%;
		}

		> .check-box {
			flex: 0 0 auto;
			width: auto;
		}

		> .text-area {
			height: 48px;
		}
	}

	.runtime-parameter-control-inline {
		min-height: 20px;
	}

	.runtime-parameter-desc {
		color: var(--ym-color-text-unit, #888);
		font-size: 11px;
	}
}
</style>
