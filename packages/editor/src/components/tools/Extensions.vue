<template>
	<WindowFrame id="extensions" no-buttons>
		<template #title>
			<TitleBar>
				{{ t('components.extensions.title') }}
				<div class="close"></div>
			</TitleBar>
		</template>

		<div class="extensions">
			<aside class="extensions-side">
				<div class="extensions-side-head">
					<span class="extensions-side-title">{{
						t('components.extensions.plugins')
					}}</span>
					<button
						type="button"
						class="extensions-icon-button"
						:title="t('components.extensions.refresh')"
						@click="refresh"
					>
						⟳
					</button>
				</div>
				<button
					type="button"
					class="extensions-button extensions-install-button"
					:disabled="installing"
					@click="installPackage"
				>
					{{ t('components.extensions.install-package') }}
				</button>
				<ul class="extensions-list">
					<li
						v-for="plugin in plugins"
						:key="plugin.id"
						class="extensions-item"
						:class="{
							selected: plugin.id === selectedId,
							disabled: !plugin.enabled
						}"
						@click="selectPlugin(plugin.id)"
					>
						<div class="extensions-item-name">
							<span class="extensions-item-title">{{ plugin.displayName }}</span>
							<span class="extensions-badge">
								{{ pluginSourceLabel(plugin) }}
							</span>
						</div>
						<div class="extensions-item-meta">
							v{{ plugin.version }} · {{ stateLabel(plugin) }}
						</div>
						<div v-if="plugin.error" class="extensions-item-error">
							{{ plugin.error }}
						</div>
					</li>
				</ul>
				<p v-if="plugins.length === 0" class="extensions-empty">
					{{ t('components.extensions.empty') }}
				</p>
			</aside>

			<section class="extensions-main">
				<header class="extensions-tabs">
					<button
						v-for="tab in tabs"
						:key="tab.id"
						type="button"
						class="extensions-tab"
						:class="{ active: tabId === tab.id }"
						@click="selectTab(tab.id)"
					>
						{{ tab.label }}
					</button>
				</header>

				<div class="extensions-body">
					<div v-if="tabId === 'overview'" class="extensions-pane">
						<p v-if="!selected" class="extensions-hint">
							{{ t('components.extensions.select-plugin') }}
						</p>
						<template v-else>
							<div class="extensions-headline">
								<div>
									<div class="extensions-name">{{ selected.displayName }}</div>
									<div class="extensions-id">
										{{ selected.id }} · v{{ selected.version }}
									</div>
								</div>
								<div class="extensions-actions">
									<button
										type="button"
										class="extensions-button"
										@click="toggleEnabled(selected)"
									>
										{{
											selected.enabled
												? t('components.extensions.disable')
												: t('components.extensions.enable')
										}}
									</button>
									<button
										v-if="selected.enabled && selected.state !== 'incompatible'"
										type="button"
										class="extensions-button"
										@click="reloadPlugin(selected)"
									>
										{{ t('components.extensions.reload') }}
									</button>
									<button
										v-if="!selected.builtin"
										type="button"
										class="extensions-button danger"
										@click="uninstallPlugin(selected)"
									>
										{{ t('components.extensions.uninstall') }}
									</button>
								</div>
							</div>

							<p v-if="selected.description" class="extensions-description">
								{{ selected.description }}
							</p>

							<dl class="extensions-meta">
								<dt>{{ t('components.extensions.type') }}</dt>
								<dd>{{ kindLabel(selected.kind) }}</dd>
								<dt v-if="selected.template">
									{{ t('components.extensions.template') }}
								</dt>
								<dd v-if="selected.template">{{ selected.template }}</dd>
								<dt>{{ t('components.extensions.source') }}</dt>
								<dd>{{ selected.source }}</dd>
								<dt v-if="selected.author">
									{{ t('components.extensions.author') }}
								</dt>
								<dd v-if="selected.author">{{ selected.author }}</dd>
								<dt>{{ t('components.extensions.activation') }}</dt>
								<dd>
									<span v-if="selected.activationEvents.length === 0">-</span>
									<span
										v-for="event in selected.activationEvents"
										:key="event"
										class="extensions-chip"
									>
										{{ event }}
									</span>
								</dd>
								<dt>{{ t('components.extensions.permissions') }}</dt>
								<dd>
									<span v-if="selected.permissions.length === 0">
										{{ t('components.extensions.permissions-empty') }}
									</span>
									<span
										v-for="permission in selected.permissions"
										:key="permission"
										class="extensions-chip"
									>
										{{ permission }}
									</span>
								</dd>
								<dt>{{ t('components.extensions.contributes') }}</dt>
								<dd>
									<span
										v-for="(count, point) in selected.contributes"
										:key="point"
										class="extensions-chip"
									>
										{{ point }} × {{ count }}
									</span>
								</dd>
							</dl>

							<div class="extensions-section-title">
								{{ t('components.extensions.diagnostics') }}
							</div>
							<p v-if="selected.diagnostics.length === 0" class="extensions-hint">
								{{ t('components.extensions.no-diagnostics') }}
							</p>
							<ul v-else class="extensions-diagnostics">
								<li
									v-for="(entry, index) in selected.diagnostics"
									:key="index"
									:class="entry.severity"
								>
									{{ entry.message }}
								</li>
							</ul>
						</template>
					</div>

					<div v-else-if="tabId === 'views'" class="extensions-pane">
						<p v-if="selectedViewRecords.length === 0" class="extensions-hint">
							{{ t('components.extensions.no-views') }}
						</p>
						<ul v-else class="extensions-rows">
							<li
								v-for="record in selectedViewRecords"
								:key="record.pluginId + ':' + record.id"
								class="extensions-row"
							>
								<div class="extensions-row-main">
									<div class="extensions-row-title">
										{{ record.contribution.title ?? record.id }}
									</div>
									<div class="extensions-row-meta">
										{{ record.id }} ·
										{{ record.contribution.location ?? 'panel' }} ·
										{{ pluginName(record.pluginId) }}
									</div>
								</div>
								<div class="extensions-row-actions">
									<button
										type="button"
										class="extensions-button"
										@click="dockView(record)"
									>
										{{ t('components.extensions.dock') }}
									</button>
									<button
										type="button"
										class="extensions-button"
										@click="openView(record)"
									>
										{{ t('components.extensions.open') }}
									</button>
								</div>
							</li>
						</ul>

						<div v-if="activeViewId" class="extensions-stage">
							<div class="extensions-stage-bar">
								<span class="extensions-stage-title">
									{{ t('components.extensions.active-view') }}:
									{{ activeViewTitle }}
								</span>
								<button
									type="button"
									class="extensions-icon-button"
									:title="t('components.extensions.close')"
									@click="closeView"
								>
									×
								</button>
							</div>
							<div class="extensions-stage-body">
								<span v-if="viewLoading" class="extensions-hint">
									{{ t('components.extensions.view-loading') }}
								</span>
								<span v-else-if="viewError" class="extensions-error">
									{{ viewError }}
								</span>
								<PluginSandboxComponent
									v-if="viewMarker"
									:marker="viewMarker"
									class="extensions-stage-component"
								/>
								<KeepAlive v-else>
									<component
										:is="viewComponent"
										v-if="viewComponent"
										:key="activeViewId"
										class="extensions-stage-component"
									/>
								</KeepAlive>
							</div>
						</div>
					</div>

					<div v-else-if="tabId === 'commands'" class="extensions-pane">
						<p v-if="selectedCommandRecords.length === 0" class="extensions-hint">
							{{ t('components.extensions.no-commands') }}
						</p>
						<ul v-else class="extensions-rows">
							<li
								v-for="record in selectedCommandRecords"
								:key="record.id"
								class="extensions-row"
							>
								<div class="extensions-row-main">
									<div class="extensions-row-title">
										{{ record.contribution.title ?? record.id }}
									</div>
									<div class="extensions-row-meta">
										{{ record.id }} · {{ pluginName(record.pluginId) }}
									</div>
								</div>
								<button
									type="button"
									class="extensions-button"
									:disabled="commandRunning === record.id"
									@click="runCommand(record.id)"
								>
									{{
										commandRunning === record.id
											? t('components.extensions.running')
											: t('components.extensions.run')
									}}
								</button>
							</li>
						</ul>
						<div v-if="commandOutput" class="extensions-output">
							<div class="extensions-section-title">
								{{ t('components.extensions.command-output') }}
							</div>
							<pre>{{ commandOutput }}</pre>
						</div>
					</div>

					<div v-else-if="tabId === 'fields'" class="extensions-pane">
						<p class="extensions-hint">{{ t('components.extensions.fields-hint') }}</p>
						<p v-if="selectedFieldRecords.length === 0" class="extensions-hint">
							{{ t('components.extensions.no-fields') }}
						</p>
						<ul v-else class="extensions-rows">
							<li
								v-for="record in selectedFieldRecords"
								:key="record.pluginId + ':' + record.id"
								class="extensions-row"
							>
								<div class="extensions-row-main">
									<div class="extensions-row-title">
										{{ record.contribution.title ?? record.contribution.type }}
									</div>
									<div class="extensions-row-meta">
										{{ record.contribution.type }} ·
										{{ pluginName(record.pluginId) }}
									</div>
								</div>
								<span class="extensions-badge">
									{{
										record.declarative
											? t('components.extensions.state-inactive')
											: t('components.extensions.state-active')
									}}
								</span>
							</li>
						</ul>
					</div>

					<div v-else-if="tabId === 'settings'" class="extensions-pane">
						<p class="extensions-hint">
							{{ t('components.extensions.settings-hint') }}
						</p>
						<p v-if="selectedSettingRecords.length === 0" class="extensions-hint">
							{{ t('components.extensions.no-settings') }}
						</p>
						<div
							v-for="record in selectedSettingRecords"
							:key="record.pluginId + ':' + record.id"
							class="extensions-setting"
						>
							<div class="extensions-setting-head">
								<span class="extensions-row-title">
									{{ record.contribution.title ?? record.id }}
								</span>
								<span class="extensions-row-meta">
									{{ pluginName(record.pluginId) }} · {{ record.id }}
								</span>
							</div>
							<p v-if="record.contribution.description" class="extensions-hint">
								{{ record.contribution.description }}
							</p>
							<div
								v-for="[key, schema] in settingEntries(record)"
								:key="key"
								class="extensions-field"
							>
								<span class="extensions-field-label">
									{{ schema.title ?? key }}
								</span>
								<div
									class="extensions-field-control"
									:class="{
										'extensions-field-control-inline': schema.type === 'boolean'
									}"
								>
									<TextBox
										v-if="schema.type === 'string'"
										:id="settingFieldId(record, key)"
										:model-value="
											String(settingValue(record, key, schema) ?? '')
										"
										:placeholder="schema.placeholder"
										@update:model-value="onTextSetting(record, key, $event)"
									/>
									<NumberBox
										v-else-if="schema.type === 'number'"
										:id="settingFieldId(record, key)"
										:model-value="numberSettingValue(record, key, schema)"
										:min="schema.minimum ?? -1000000000"
										:max="schema.maximum ?? 1000000000"
										:step="schema.step ?? 1"
										decimals="10"
										@update:model-value="onNumberSetting(record, key, $event)"
									/>
									<CheckBox
										v-else-if="schema.type === 'boolean'"
										:id="settingFieldId(record, key)"
										standard
										:model-value="Boolean(settingValue(record, key, schema))"
										@update:model-value="onBooleanSetting(record, key, $event)"
									/>
									<SelectBox
										v-else-if="schema.type === 'select'"
										:id="settingFieldId(record, key)"
										:model-value="selectSettingValue(record, key, schema)"
										:items="selectSettingItems(schema)"
										@update:model-value="
											onSelectSetting(record, key, schema, $event)
										"
									/>
									<template v-else-if="schema.type === 'custom'">
										<PluginFieldRenderer
											v-if="customFieldFor(schema) !== undefined"
											:component="customFieldFor(schema)"
											:model-value="settingValue(record, key, schema)"
											@update:model-value="
												onCustomSetting(record, key, $event)
											"
										/>
										<span v-else class="extensions-hint">
											{{
												t('components.extensions.custom-field-missing', {
													type: schema.fieldType ?? ''
												})
											}}
										</span>
									</template>
								</div>
								<span v-if="schema.description" class="extensions-field-desc">
									{{ schema.description }}
								</span>
							</div>
						</div>
					</div>

					<div v-else-if="tabId === 'runtime'" class="extensions-pane">
						<RuntimePluginsPanel :plugin-id="selectedId" />
					</div>
				</div>
			</section>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import {
	computed,
	markRaw,
	nextTick,
	onBeforeUnmount,
	onMounted,
	reactive,
	ref,
	shallowRef,
	type Component
} from 'vue';
import { useI18n } from 'vue-i18n';
import type {
	CommandContribution,
	Disposable,
	InspectorField,
	SettingsContribution,
	SettingsPropertySchema,
	ViewContribution
} from '@open-yami/plugin-sdk';
import type {
	ContributionRecord,
	HostChange,
	PluginHost,
	PluginRecordSnapshot
} from '@open-yami/plugin-host';
import CheckBox from '@app/components/common/CheckBox.vue';
import NumberBox from '@app/components/common/NumberBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import TextBox from '@app/components/common/TextBox.vue';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import PluginFieldRenderer from '@app/components/plugins/PluginFieldRenderer.vue';
import PluginSandboxComponent from '@app/components/plugins/PluginSandboxComponent.vue';
import RuntimePluginsPanel from '@app/components/plugins/RuntimePluginsPanel.vue';
import { Toast } from '@app/components/toast';
import { ensureEditorPluginHost, refreshInstalledPlugins } from '@app/plugins/editor-plugin-host';
import { startPluginMenuBridge } from '@app/plugins/menu-bridge';
import { isSandboxComponentMarker } from '@app/plugins/sandbox/marker';
import type { SandboxComponentMarker } from '@app/plugins/sandbox/protocol.ts';
import { pluginViewTabValue } from '@app/plugins/view-bridge';
import { Layout } from '@app/engine/layout/layout.ts';

type TabId = 'overview' | 'views' | 'commands' | 'fields' | 'settings' | 'runtime';

const { t } = useI18n();

const host = shallowRef<PluginHost | null>(null);
const plugins = ref<PluginRecordSnapshot[]>([]);
const selectedId = ref('');
const tabId = ref<TabId>('overview');
const viewRecords = ref<ContributionRecord<ViewContribution>[]>([]);
const commandRecords = ref<ContributionRecord<CommandContribution>[]>([]);
const fieldRecords = ref<ContributionRecord<InspectorField>[]>([]);
const settingRecords = ref<ContributionRecord<SettingsContribution>[]>([]);
const settingValues = reactive<Record<string, Record<string, unknown>>>({});
const activeViewId = ref('');
const activeViewTitle = ref('');
const viewComponent = shallowRef<Component | null>(null);
const viewMarker = shallowRef<SandboxComponentMarker | null>(null);
const viewLoading = ref(false);
const viewError = ref('');
const commandRunning = ref('');
const commandOutput = ref('');
const installing = ref(false);

let unsubscribe: Disposable | null = null;
let unmounted = false;

const tabs = computed<Array<{ id: TabId; label: string }>>(() => [
	{ id: 'overview', label: t('components.extensions.tab-overview') },
	{ id: 'views', label: t('components.extensions.tab-views') },
	{ id: 'commands', label: t('components.extensions.tab-commands') },
	{ id: 'fields', label: t('components.extensions.tab-fields') },
	{ id: 'settings', label: t('components.extensions.tab-settings') },
	{ id: 'runtime', label: t('components.extensions.tab-runtime') }
]);

const selected = computed(
	() => plugins.value.find((plugin) => plugin.id === selectedId.value) ?? null
);

const selectedViewRecords = computed(() =>
	viewRecords.value.filter((record) => record.pluginId === selectedId.value)
);
const selectedCommandRecords = computed(() =>
	commandRecords.value.filter((record) => record.pluginId === selectedId.value)
);
const selectedFieldRecords = computed(() =>
	fieldRecords.value.filter((record) => record.pluginId === selectedId.value)
);
const selectedSettingRecords = computed(() =>
	settingRecords.value.filter((record) => record.pluginId === selectedId.value)
);

function selectPlugin(pluginId: string): void {
	if (selectedId.value === pluginId) return;
	selectedId.value = pluginId;
	closeView();
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function stateLabel(plugin: PluginRecordSnapshot): string {
	if (!plugin.enabled) return t('components.extensions.disabled');
	return t(`components.extensions.state-${plugin.state}`);
}

function pluginName(pluginId: string): string {
	const plugin = plugins.value.find((entry) => entry.id === pluginId);
	return plugin ? plugin.displayName : pluginId;
}

function pluginSourceLabel(plugin: PluginRecordSnapshot): string {
	if (plugin.builtin) return t('components.extensions.builtin');
	if (plugin.source.startsWith('dev:')) return t('components.extensions.dev');
	return t('components.extensions.installed');
}

function kindLabel(kind: string): string {
	return t(`components.extensions.kind-${kind}`);
}

function settingKey(record: ContributionRecord<SettingsContribution>): string {
	return `${record.pluginId}:${record.id}`;
}

function settingEntries(
	record: ContributionRecord<SettingsContribution>
): Array<[string, SettingsPropertySchema]> {
	const properties = record.contribution.schema?.properties ?? {};
	return Object.entries(properties);
}

function settingValue(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	schema: SettingsPropertySchema
): unknown {
	const values = settingValues[settingKey(record)];
	if (values && key in values) return values[key];
	return schema.default;
}

function settingFieldId(record: ContributionRecord<SettingsContribution>, key: string): string {
	return `extensions-setting-${record.pluginId}-${record.id}-${key}`.replace(
		/[^a-zA-Z0-9_-]/g,
		'-'
	);
}

function numberSettingValue(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	schema: SettingsPropertySchema
): number {
	const value = settingValue(record, key, schema);
	if (typeof value === 'number') return value;
	if (typeof value === 'string' && value.trim() !== '') {
		const number = Number(value);
		if (Number.isFinite(number)) return number;
	}
	return 0;
}

function selectSettingItems(
	schema: SettingsPropertySchema
): Array<{ name: string; value: unknown }> {
	return (schema.options ?? []).map((option) => ({
		name: option.label,
		value: option.value
	}));
}

function selectSettingValue(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	schema: SettingsPropertySchema
): unknown {
	const value = settingValue(record, key, schema);
	const option = (schema.options ?? []).find(
		(entry) => Object.is(entry.value, value) || String(entry.value) === String(value)
	);
	return option ? option.value : value;
}

const attemptedCustomFieldPlugins = new Set<string>();

function customFieldFor(schema: SettingsPropertySchema): unknown {
	if (!schema.fieldType) return undefined;
	const record = fieldRecords.value.find(
		(entry) => entry.contribution.type === schema.fieldType && !entry.declarative
	);
	return record?.contribution.component;
}

function ensureCustomFieldRenderers(): void {
	const current = host.value;
	if (!current) return;
	const toActivate = new Set<string>();
	for (const record of settingRecords.value) {
		const properties = record.contribution.schema?.properties ?? {};
		for (const schema of Object.values(properties)) {
			if (schema.type !== 'custom' || !schema.fieldType) continue;
			if (customFieldFor(schema) !== undefined) continue;
			const field = fieldRecords.value.find(
				(entry) => entry.contribution.type === schema.fieldType
			);
			if (!field || attemptedCustomFieldPlugins.has(field.pluginId)) continue;
			attemptedCustomFieldPlugins.add(field.pluginId);
			toActivate.add(field.pluginId);
		}
	}
	for (const pluginId of toActivate) {
		void current.activate(pluginId).catch(() => undefined);
	}
}

function selectTab(id: TabId): void {
	tabId.value = id;
	if (id === 'settings') ensureCustomFieldRenderers();
}

function refresh(): void {
	const current = host.value;
	if (!current) return;
	plugins.value = current.list();
	viewRecords.value = current.registry.list('views');
	commandRecords.value = current.registry.list('commands');
	fieldRecords.value = current.registry.list('inspector.fields');
	settingRecords.value = current.registry.list('settings');
	if (!selectedId.value || !plugins.value.some((plugin) => plugin.id === selectedId.value)) {
		selectedId.value = plugins.value[0]?.id ?? '';
	}
	for (const record of settingRecords.value) {
		try {
			settingValues[settingKey(record)] = current.getSettingValues(
				record.pluginId,
				record.id
			);
		} catch {
			// 插件停用后声明式设置会被移除，忽略过期项
		}
	}
	ensureCustomFieldRenderers();
}

function resolveComponent(input: unknown): Promise<Component> {
	return Promise.resolve().then(async () => {
		const loaded = typeof input === 'function' ? await (input as () => unknown)() : input;
		if (loaded && typeof loaded === 'object') {
			const module = loaded as { default?: unknown };
			const candidate = (module.default ?? loaded) as unknown;
			if (candidate && (typeof candidate === 'object' || typeof candidate === 'function')) {
				return candidate as Component;
			}
		}
		if (typeof loaded === 'function') return loaded as Component;
		throw new Error(t('components.extensions.invalid-component'));
	});
}

function closeView(): void {
	activeViewId.value = '';
	activeViewTitle.value = '';
	viewComponent.value = null;
	viewMarker.value = null;
	viewError.value = '';
}

async function openView(record: ContributionRecord<ViewContribution>): Promise<void> {
	const current = host.value;
	if (!current) return;
	viewError.value = '';
	viewComponent.value = null;
	viewMarker.value = null;
	viewLoading.value = true;
	activeViewId.value = record.id;
	activeViewTitle.value = record.contribution.title ?? record.id;
	try {
		await current.activate(record.pluginId);
		const live = current.registry.get('views', record.id);
		const component = live?.contribution.component;
		if (component === undefined) {
			throw new Error(t('components.extensions.no-component'));
		}
		if (isSandboxComponentMarker(component)) {
			viewMarker.value = component;
			viewLoading.value = false;
			refresh();
			return;
		}
		const resolved = await resolveComponent(component);
		if (activeViewId.value === record.id) {
			activeViewTitle.value = live?.contribution.title ?? record.id;
			viewComponent.value = markRaw(resolved);
		}
	} catch (error) {
		viewComponent.value = null;
		viewMarker.value = null;
		viewError.value = messageOf(error);
		activeViewId.value = record.id;
		activeViewTitle.value = record.contribution.title ?? record.id;
		Toast.error(viewError.value);
	} finally {
		viewLoading.value = false;
		refresh();
	}
}

async function dockView(record: ContributionRecord<ViewContribution>): Promise<void> {
	const current = host.value;
	if (!current) return;
	await nextTick();
	const added = await Layout.addTabToActivePage!(pluginViewTabValue(record.id), 'inspector');
	if (!added) {
		Toast.error(t('components.extensions.dock-failed'));
		return;
	}
	Toast.show(t('components.extensions.docked'), 'success', 3000);
}

async function toggleEnabled(plugin: PluginRecordSnapshot): Promise<void> {
	const current = host.value;
	if (!current) return;
	try {
		await current.setEnabled(plugin.id, !plugin.enabled);
	} catch (error) {
		Toast.error(messageOf(error));
	}
	refresh();
}

async function reloadPlugin(plugin: PluginRecordSnapshot): Promise<void> {
	const current = host.value;
	if (!current) return;
	try {
		await current.reload(plugin.id);
	} catch (error) {
		Toast.error(messageOf(error));
	}
	refresh();
}

async function installPackage(): Promise<void> {
	const bridge = window.yami;
	if (!bridge) {
		Toast.error(t('components.extensions.install-unavailable'));
		return;
	}
	installing.value = true;
	try {
		const result = await bridge.invoke.pluginInstall();
		if (result.cancelled) return;
		if (!result.ok) {
			Toast.error(result.error ?? t('components.extensions.install-failed'));
			return;
		}
		await refreshInstalledPlugins();
		refresh();
		Toast.show(
			t('components.extensions.install-success', {
				name: result.pluginId ?? '',
				version: result.version ?? ''
			}),
			'success',
			4000
		);
	} catch (error) {
		Toast.error(messageOf(error));
	} finally {
		installing.value = false;
	}
}

async function uninstallPlugin(plugin: PluginRecordSnapshot): Promise<void> {
	const current = host.value;
	if (!current) return;
	const confirmed = window.confirm(
		t('components.extensions.uninstall-confirm', { name: plugin.displayName })
	);
	if (!confirmed) return;
	try {
		if (plugin.source.startsWith('installed:')) {
			const bridge = window.yami;
			if (!bridge) {
				Toast.error(t('components.extensions.install-unavailable'));
				return;
			}
			const result = await bridge.invoke.pluginUninstall(plugin.id);
			if (!result.ok) {
				Toast.error(result.error ?? t('components.extensions.uninstall-failed'));
				return;
			}
			await refreshInstalledPlugins();
		} else {
			await current.uninstall(plugin.id);
		}
	} catch (error) {
		Toast.error(messageOf(error));
	}
	refresh();
}

async function runCommand(id: string): Promise<void> {
	const current = host.value;
	if (!current) return;
	commandRunning.value = id;
	commandOutput.value = '';
	try {
		const result = await current.executeCommand(id);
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
		commandRunning.value = '';
		refresh();
	}
}

async function updateSetting(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	value: unknown
): Promise<void> {
	const current = host.value;
	if (!current) return;
	try {
		await current.setSettingValue(record.pluginId, record.id, key, value);
		settingValues[settingKey(record)] = current.getSettingValues(record.pluginId, record.id);
	} catch (error) {
		Toast.error(messageOf(error));
		refresh();
	}
}

function onTextSetting(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	value: string
): void {
	void updateSetting(record, key, value);
}

function onNumberSetting(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	value: number
): void {
	if (Number.isFinite(value)) void updateSetting(record, key, value);
}

function onBooleanSetting(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	value: boolean
): void {
	void updateSetting(record, key, value);
}

function onSelectSetting(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	schema: SettingsPropertySchema,
	value: unknown
): void {
	const option = schema.options?.find(
		(entry) => Object.is(entry.value, value) || String(entry.value) === String(value)
	);
	void updateSetting(record, key, option ? option.value : value);
}

function onCustomSetting(
	record: ContributionRecord<SettingsContribution>,
	key: string,
	value: unknown
): void {
	void updateSetting(record, key, value);
}

function onHostChange(change: HostChange): void {
	refresh();
	if (!change.pluginId) return;
	const plugin = plugins.value.find((entry) => entry.id === change.pluginId);
	if (activeViewId.value) {
		const record = viewRecords.value.find((entry) => entry.id === activeViewId.value);
		if (record && record.pluginId === change.pluginId) {
			if (change.type === 'state' && plugin?.state === 'active') {
				void openView(record);
			} else if (change.type === 'state' && plugin?.state !== 'activating') {
				closeView();
			}
		}
	}
	if (change.type === 'unregistered' && activeViewId.value) {
		const record = viewRecords.value.find((entry) => entry.id === activeViewId.value);
		if (!record) closeView();
	}
}

onMounted(() => {
	void (async () => {
		try {
			const current = await ensureEditorPluginHost();
			if (unmounted) return;
			host.value = current;
			startPluginMenuBridge();
			unsubscribe = current.subscribe(onHostChange);
			refresh();
			await current.fireActivationEvent('onStartup');
		} catch (error) {
			Toast.error(messageOf(error));
		}
	})();
});

onBeforeUnmount(() => {
	unmounted = true;
	unsubscribe?.dispose();
	unsubscribe = null;
});
</script>

<style lang="scss">
#extensions {
	width: 920px;
	height: 640px;
}

#extensions .extensions {
	display: flex;
	height: 100%;
	min-height: 0;
	font-size: 13px;
	color: var(--ym-color-text, #ddd);

	button {
		position: static;
		width: auto;
		height: auto;
		font-family: inherit;
	}

	.extensions-side {
		display: flex;
		flex: 0 0 250px;
		flex-direction: column;
		min-height: 0;
		width: 250px;
		border-right: 1px solid var(--ym-color-border, #444);
		background-color: var(--ym-color-surface, #202020);
	}

	.extensions-side-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 10px;
		border-bottom: 1px solid var(--ym-color-border, #444);
	}

	.extensions-side-title {
		font-weight: 600;
	}

	.extensions-list {
		flex: 1 1 auto;
		margin: 0;
		padding: 4px 0;
		overflow-y: auto;
		list-style: none;
	}

	.extensions-item {
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 7px 10px;
		cursor: pointer;
		border-left: 2px solid transparent;

		&:hover {
			background-color: var(--ym-color-surface-hover, #2a2a2a);
		}

		&.selected {
			border-left-color: var(--ym-color-primary, #4a90d9);
			background-color: var(--ym-color-surface-hover, #2a2a2a);
		}

		&.disabled {
			opacity: 0.65;
		}
	}

	.extensions-item-name {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
	}

	.extensions-item-title {
		overflow: hidden;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.extensions-item-meta {
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
	}

	.extensions-item-error {
		font-size: 11px;
		color: var(--ym-color-text-error, #e05a4d);
		overflow-wrap: anywhere;
	}

	.extensions-empty {
		padding: 10px;
		margin: 0;
		color: var(--ym-color-text-unit, #999);
	}

	.extensions-badge {
		flex: 0 0 auto;
		padding: 1px 5px;
		border-radius: 3px;
		background-color: var(--ym-color-badge-bg, rgba(255, 255, 255, 0.1));
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
	}

	.extensions-main {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}

	.extensions-tabs {
		display: flex;
		gap: 2px;
		padding: 0 8px;
		border-bottom: 1px solid var(--ym-color-border, #444);
	}

	.extensions-tab {
		padding: 8px 12px;
		border: 0;
		border-bottom: 2px solid transparent;
		background: none;
		color: var(--ym-color-text-unit, #999);
		font-size: 13px;
		cursor: pointer;

		&:hover {
			color: var(--ym-color-text, #ddd);
		}

		&.active {
			border-bottom-color: var(--ym-color-primary, #4a90d9);
			color: var(--ym-color-text, #ddd);
		}
	}

	.extensions-body {
		flex: 1 1 auto;
		min-height: 0;
		overflow: hidden;
	}

	.extensions-pane {
		box-sizing: border-box;
		height: 100%;
		padding: 12px 14px;
		overflow-y: auto;
	}

	.extensions-hint {
		margin: 4px 0;
		color: var(--ym-color-text-unit, #999);
		line-height: 1.5;
	}

	.extensions-headline {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.extensions-name {
		font-size: 16px;
		font-weight: 600;
	}

	.extensions-id {
		margin-top: 2px;
		font-size: 12px;
		color: var(--ym-color-text-unit, #999);
	}

	.extensions-actions {
		display: flex;
		flex: 0 0 auto;
		flex-wrap: wrap;
		gap: 6px;
		justify-content: flex-end;
	}

	.extensions-button {
		padding: 4px 10px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #333);
		color: var(--ym-color-text, #ddd);
		font-size: 12px;
		cursor: pointer;

		&:hover:not(:disabled) {
			background-color: var(--ym-color-surface-hover, #3a3a3a);
		}

		&:disabled {
			opacity: 0.5;
			cursor: default;
		}

		&.danger {
			color: var(--ym-color-danger, #e05a4d);
		}
	}

	.extensions-icon-button {
		padding: 2px 6px;
		border: 0;
		border-radius: var(--ym-radius-md, 4px);
		background: none;
		color: var(--ym-color-text-unit, #999);
		font-size: 15px;
		cursor: pointer;

		&:hover {
			background-color: var(--ym-color-surface-hover, #2a2a2a);
			color: var(--ym-color-text, #ddd);
		}
	}

	.extensions-description {
		margin: 10px 0;
		line-height: 1.6;
	}

	.extensions-meta {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 4px 12px;
		margin: 10px 0;

		dt {
			color: var(--ym-color-text-unit, #999);
		}

		dd {
			margin: 0;
			overflow-wrap: anywhere;
		}
	}

	.extensions-chip {
		display: inline-block;
		padding: 1px 6px;
		margin: 0 4px 4px 0;
		border-radius: 3px;
		background-color: var(--ym-color-badge-bg, rgba(255, 255, 255, 0.08));
		font-size: 11px;
		font-family: var(--ym-font-mono, monospace);
	}

	.extensions-section-title {
		margin: 12px 0 6px;
		font-weight: 600;
	}

	.extensions-diagnostics {
		margin: 0;
		padding-left: 18px;
		line-height: 1.6;

		li.error {
			color: var(--ym-color-text-error, #e05a4d);
		}

		li.warning {
			color: var(--ym-color-warning, #e8a33d);
		}
	}

	.extensions-rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.extensions-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 2px;
		border-bottom: 1px solid var(--ym-color-border, #333);
	}

	.extensions-row-main {
		min-width: 0;
	}

	.extensions-row-actions {
		display: flex;
		flex: 0 0 auto;
		gap: 6px;
	}

	.extensions-install-button {
		margin: 8px 12px 0;
	}

	.extensions-row-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.extensions-row-meta {
		margin-top: 2px;
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
		overflow-wrap: anywhere;
	}

	.extensions-stage {
		display: flex;
		flex-direction: column;
		margin-top: 12px;
		border: 1px solid var(--ym-color-border, #444);
		border-radius: var(--ym-radius-md, 4px);
		overflow: hidden;
	}

	.extensions-stage-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 4px 8px;
		border-bottom: 1px solid var(--ym-color-border, #444);
		background-color: var(--ym-color-surface, #222);
	}

	.extensions-stage-title {
		font-size: 12px;
		color: var(--ym-color-text-unit, #999);
	}

	.extensions-stage-body {
		position: relative;
		min-height: 220px;
		max-height: 340px;
		overflow: auto;
	}

	.extensions-stage-component {
		display: block;
		min-height: 220px;
	}

	.extensions-error {
		display: block;
		padding: 10px;
		color: var(--ym-color-text-error, #e05a4d);
		white-space: pre-wrap;
	}

	.extensions-output {
		margin-top: 12px;

		pre {
			margin: 0;
			padding: 8px;
			overflow: auto;
			border-radius: var(--ym-radius-md, 4px);
			background-color: var(--ym-color-code-bg, rgba(0, 0, 0, 0.25));
			font-family: var(--ym-font-mono, monospace);
			font-size: 12px;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
		}
	}

	.extensions-setting {
		padding: 8px 0 12px;
		border-bottom: 1px solid var(--ym-color-border, #333);
	}

	.extensions-setting-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 10px;
	}

	.extensions-field {
		display: grid;
		grid-template-columns: 160px minmax(0, 1fr);
		align-items: center;
		gap: 4px 10px;
		margin-top: 8px;
	}

	.extensions-field-label {
		color: var(--ym-color-text, #ddd);
	}

	.extensions-field-desc {
		grid-column: 2;
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
	}

	.extensions-field-control {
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
	}

	.extensions-field-control-inline {
		min-height: 20px;
	}
}
</style>
