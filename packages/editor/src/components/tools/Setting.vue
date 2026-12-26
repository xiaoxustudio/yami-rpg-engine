<template>
	<WindowFrame id="setting" @confirm="onConfirm" @open="onOpen" @closed="onClosed">
		<template #title
			><TitleBar id="setting-title"
				>{{ t('components.setting.title') }}
				<div class="maximize" />
				<div class="close" /> </TitleBar
		></template>

		<div id="setting-layout">
			<YMSettingsNav id="setting-nav" v-model="activeSection" :groups="navGroups" />
			<YMSettingsContent id="setting-content">
				<section
					v-for="view in sectionViews"
					v-show="activeSection === view.rootId"
					:key="view.key"
					:id="view.paneId"
				>
					<div class="text setting-title" :id="view.titleId">{{ view.title }}</div>
					<div class="grid-box">
						<template v-for="field in view.fields" :key="field.id">
							<div class="text" :id="field.option.labelId">{{ field.label }}</div>
							<TextBox
								v-if="field.option.type === 'text'"
								:id="field.id"
								:label="field.label"
								:model-value="textValue(field)"
								:class="{ invalid: isInvalid(field) }"
								v-tip="field.tip"
								@update:model-value="(value) => updateField(field, value)"
							/>
							<NumberBox
								v-else-if="field.option.type === 'number'"
								:id="field.id"
								:label="field.label"
								:model-value="numberValue(field)"
								:min="field.option.min ?? 0"
								:max="field.option.max ?? 0"
								:step="field.option.step ?? 1"
								:decimals="field.option.decimals ?? 0"
								:class="{ invalid: isInvalid(field) }"
								v-tip="field.tip"
								@update:model-value="(value) => updateField(field, value)"
							/>
							<CheckBox
								v-else-if="field.option.type === 'checkbox'"
								:id="field.id"
								class="standard"
								:model-value="booleanValue(field)"
								:class="{ invalid: isInvalid(field) }"
								v-tip="field.tip"
								@update:model-value="(value) => updateField(field, value)"
							/>
							<SelectBox
								v-else-if="field.option.type === 'select'"
								:id="field.id"
								:label="field.label"
								:model-value="selectValue(field)"
								:items="selectItems[field.id] ?? []"
								:class="{ invalid: isInvalid(field) }"
								v-tip="field.tip"
								@update:model-value="(value) => updateField(field, value)"
							/>
						</template>
						<template v-if="view.aiCustom">
							<div class="text">
								{{ t('components.setting-ai-resourceIndex.label') }}
							</div>
							<div id="setting-ai-resourceIndex-box">
								<span id="setting-ai-resourceIndex-status">{{
									indexStatusText
								}}</span>
								<button
									id="setting-ai-resourceIndex-build"
									type="button"
									:disabled="indexing"
									@click="onBuildResourceIndex"
								>
									{{ t('components.setting-ai-resourceIndex-build.content') }}
								</button>
							</div>
							<div class="text">
								{{ t('components.setting-ai-connection.label') }}
							</div>
							<div id="setting-ai-test-box">
								<button
									id="setting-ai-test"
									type="button"
									:disabled="testing"
									@click="onTestAi"
								>
									{{ t('components.setting-ai-test.content') }}
								</button>
								<span id="setting-ai-test-result">
									<template v-if="testStatus === 'testing'">
										{{ t('components.setting-ai-test-testing.content') }}
									</template>
									<template v-else-if="testStatus === 'ok'">
										{{ t('components.setting-ai-test-ok.content') }}
									</template>
									<template v-else-if="testStatus === 'fail'">
										{{ t('components.setting-ai-test-fail.content') }}
										{{ testDetail }}
									</template>
								</span>
							</div>
						</template>
					</div>
				</section>
			</YMSettingsContent>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { Window } from '@app/tools/window-object.ts';
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue';
import {
	provideSettingWindowBridge,
	resetSettingWindowBridge
} from '@app/composables/setting-window-bridge';
import { useI18n } from 'vue-i18n';
import { YMSettingsContent, YMSettingsNav, type SettingsNavGroup } from '@open-yami/ui-kit';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import CheckBox from '@app/components/common/CheckBox.vue';
import NumberBox from '@app/components/common/NumberBox.vue';
import TextBox from '@app/components/common/TextBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import { getAiConfig } from '@app/services/ai/config.ts';
import {
	rebuildResourceIndex,
	resourceIndexStatus
} from '@app/services/ai/resource-index/index.ts';
import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { settingSchema } from '@app/services/project/setting-config/schema.ts';
import type {
	SelectItem,
	SettingConfigShape,
	SettingOption,
	SettingSection
} from '@app/services/project/setting-config/types.ts';
import { ApkBuilder } from '@app/module/apkbuilder.ts';

const onConfirm = () => {
	Window.close?.('setting');
};

const { t, te, locale } = useI18n();

const activeSection = ref('server');
const testing = ref(false);
const testStatus = ref<'' | 'testing' | 'ok' | 'fail'>('');
const testDetail = ref('');
const indexing = computed(() => resourceIndexStatus.state === 'building');
const indexStatusText = computed(() => {
	const status = resourceIndexStatus;
	if (status.state === 'building') {
		return `${t('components.setting-ai-resourceIndex-building.content')} ${status.progress.done}/${status.progress.total}`;
	}
	if (status.state === 'ready') {
		return `${t('components.setting-ai-resourceIndex-ready.content')} ${status.total} ${t('components.setting-ai-resourceIndex-unit.content')}`;
	}
	if (status.state === 'error') {
		return t('components.setting-ai-resourceIndex-error.content');
	}
	return t('components.setting-ai-resourceIndex-idle.content');
});
const onBuildResourceIndex = (): void => {
	if (indexing.value) return;
	void rebuildResourceIndex();
};

const onTestAi = async (): Promise<void> => {
	if (testing.value) return;
	testing.value = true;
	testStatus.value = 'testing';
	testDetail.value = '';
	try {
		const result = await YamiIpc.invoke.aiChatTest({ config: getAiConfig() });
		if (result.ok) {
			testStatus.value = 'ok';
		} else {
			testStatus.value = 'fail';
			testDetail.value = result.message;
		}
	} catch (error) {
		testStatus.value = 'fail';
		testDetail.value = (error as Error).message;
	} finally {
		testing.value = false;
	}
};

const navGroups = computed<SettingsNavGroup[]>(() => [
	{
		id: 'general',
		label: t('components.setting-group-general.content'),
		items: [
			{ id: 'server', label: t('components.setting-title-server.content') },
			{ id: 'ai', label: t('components.setting-title-ai.content') },
			{ id: 'other', label: t('components.setting-title-other.content') },
			{ id: 'startup', label: t('components.setting-title-startup.content') },
			{ id: 'update', label: t('components.setting-title-update.content') }
		]
	},
	{
		id: 'build',
		label: t('components.setting-group-build.content'),
		items: [
			{ id: 'apkbuild', label: t('components.setting-title-apkbuild.content') },
			{ id: 'signed', label: t('components.setting-title-signed.content') }
		]
	},
	{
		id: 'resource',
		label: t('components.setting-group-resource.content'),
		items: [
			{ id: 'recent', label: t('components.setting-title-recent.content') },
			{ id: 'github', label: t('components.setting-title-github.content') }
		]
	}
]);

interface SettingFieldView {
	id: string;
	sectionPath: string[];
	option: SettingOption;
	label: string;
	tip: string;
}

interface SettingSectionView {
	key: string;
	rootId: string;
	paneId: string;
	titleId: string;
	title: string;
	fields: SettingFieldView[];
	aiCustom: boolean;
}

const config = shallowRef<SettingConfigShape>(reactive(SettingConfig.config));
const selectItems = reactive<Record<string, SelectItem[]>>({});
const errors = reactive<Record<string, string | null>>({});

const optionIdOf = (sectionPath: string[], option: SettingOption): string =>
	option.id ?? `setting-${[...sectionPath, option.key].join('-')}`;

const readConfigValue = (sectionPath: string[], key: string): unknown => {
	let value: unknown = config.value;
	for (const part of sectionPath) {
		value = (value as Record<string, unknown> | undefined)?.[part];
	}
	return (value as Record<string, unknown> | undefined)?.[key];
};

const writeConfigValue = (sectionPath: string[], key: string, value: unknown): void => {
	let target = config.value as unknown as Record<string, unknown>;
	for (const part of sectionPath) {
		if (target[part] == null || typeof target[part] !== 'object') target[part] = {};
		target = target[part] as Record<string, unknown>;
	}
	target[key] = value;
};

const resolvePathTip = (value: unknown): string => {
	const line = typeof value === 'string' ? value : String(value ?? '');
	try {
		return ApkBuilder.processPathOnly(line);
	} catch {
		return line;
	}
};

const labelOf = (sectionPath: string[], option: SettingOption): string => {
	if (option.labelKey) return t(`confirmation.${option.labelKey}`) || option.labelFallback || '';
	const key = `components.${optionIdOf(sectionPath, option)}.label`;
	return te(key) ? t(key) : (option.labelFallback ?? '');
};

const titleOf = (titleId: string, section: SettingSection): string => {
	if (section.titleKey)
		return t(`confirmation.${section.titleKey}`) || section.titleFallback || '';
	const key = `components.${titleId}.content`;
	return te(key) ? t(key) : (section.titleFallback ?? '');
};

const tipOf = (sectionPath: string[], option: SettingOption): string => {
	if (option.tooltipPath) return resolvePathTip(readConfigValue(sectionPath, option.key));
	const key = `components.${optionIdOf(sectionPath, option)}.tip`;
	return te(key) ? t(key) : '';
};

const sectionViews = computed<SettingSectionView[]>(() => {
	const views: SettingSectionView[] = [];
	const walk = (sections: SettingSection[], basePath: string[], rootId: string): void => {
		for (const section of sections) {
			const path = [...basePath, section.id];
			const root = rootId || section.id;
			const titleId = `setting-title-${path.join('-')}`;
			const fields: SettingFieldView[] = [];
			for (const option of section.options) {
				if (option.hidden) continue;
				fields.push({
					id: optionIdOf(path, option),
					sectionPath: path,
					option,
					label: labelOf(path, option),
					tip: tipOf(path, option)
				});
			}
			views.push({
				key: path.join('-'),
				rootId: root,
				paneId: `setting-pane-${path.join('-')}`,
				titleId,
				title: titleOf(titleId, section),
				fields,
				aiCustom: path.length === 1 && section.id === 'ai'
			});
			if (section.subgroups) walk(section.subgroups, path, root);
		}
	};
	walk(settingSchema, [], '');
	return views;
});

const textValue = (field: SettingFieldView): string => {
	const value = readConfigValue(field.sectionPath, field.option.key);
	return value == null ? '' : String(value);
};

const numberValue = (field: SettingFieldView): number => {
	const value = Number(readConfigValue(field.sectionPath, field.option.key));
	return Number.isFinite(value) ? value : 0;
};

const booleanValue = (field: SettingFieldView): boolean =>
	Boolean(readConfigValue(field.sectionPath, field.option.key));

const selectValue = (field: SettingFieldView): unknown =>
	readConfigValue(field.sectionPath, field.option.key);

const isInvalid = (field: SettingFieldView): boolean => Boolean(errors[field.id]);

const updateField = (field: SettingFieldView, value: unknown): void => {
	writeConfigValue(field.sectionPath, field.option.key, value);
	const target = config.value as unknown as Record<string, unknown>;
	const settingValue = value as string | number | boolean;
	errors[field.id] = field.option.validate ? field.option.validate(settingValue, target) : null;
	field.option.onChange?.(settingValue, target);
};

const selectDefs: Array<{ id: string; option: SettingOption }> = [];
const collectSelectDefs = (sections: SettingSection[], basePath: string[]): void => {
	for (const section of sections) {
		const path = [...basePath, section.id];
		for (const option of section.options) {
			if (!option.hidden && option.type === 'select' && option.optionsFn) {
				selectDefs.push({ id: optionIdOf(path, option), option });
			}
		}
		if (section.subgroups) collectSelectDefs(section.subgroups, path);
	}
};
collectSelectDefs(settingSchema, []);

let selectLoadSeq = 0;
let opened = false;

const reloadSelectItems = async (): Promise<void> => {
	const seq = ++selectLoadSeq;
	await Promise.all(
		selectDefs.map(async ({ id, option }) => {
			try {
				const items = await option.optionsFn!({
					get: (key: string) => t(`confirmation.${key}`),
					config: config.value as unknown as Record<string, unknown>
				});
				if (seq !== selectLoadSeq) return;
				selectItems[id] = items;
			} catch (error) {
				console.warn('[setting] select options failed:', id, error);
			}
		})
	);
};

const onOpen = (): void => {
	SettingConfig.load();
	config.value = reactive(SettingConfig.config);
	const pending = SettingConfig.takePendingSection();
	if (pending) activeSection.value = pending;
	for (const key of Object.keys(errors)) delete errors[key];
	opened = true;
	void reloadSelectItems();
};

const onClosed = (): void => {
	SettingConfig.save();
};

watch(locale, () => {
	if (opened) void reloadSelectItems();
});

onMounted(() => {
	const api = {
		openSection: (id: string) => {
			activeSection.value = id;
		}
	};
	provideSettingWindowBridge(api);
	onUnmounted(() => resetSettingWindowBridge(api));
});
</script>

<style lang="scss">
@use 'abstracts' as ym;

#setting {
	@include ym.dialog-window(760px, 640px);
}

#setting-layout {
	display: flex;
	width: 100%;
	height: 100%;
	min-height: 0;
	box-sizing: border-box;
}

#setting-content {
	box-sizing: border-box;
}

#setting-content section {
	display: block;
	max-width: 620px;
	margin: 0 auto;
}

#setting-content .setting-title {
	display: block;
	margin: 0 0 14px;
	padding: 0;
	font-size: 20px;
	font-weight: 600;
	grid-column: auto;
	white-space: normal;
}

#setting-content .grid-box {
	margin: 0 0 18px;
	grid-template-columns: 150px minmax(0, 1fr);
	grid-gap: 8px 16px;
}

#setting-content .grid-box > .text {
	line-height: 28px;
	border: 0;
	outline: 0;
	background: transparent;
	box-shadow: none;
	text-decoration: none;
}
#setting-ai-resourceIndex-box {
	display: flex;
	align-items: center;
	min-height: 28px;
	column-gap: 8px;
}

#setting-ai-resourceIndex-status {
	flex: 1;
	min-width: 0;
	color: var(--text-color-unit);
	font-size: 12px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

#setting-ai-resourceIndex-build {
	position: static;
	width: auto;
	height: 24px;
	padding: 0 12px;
}

#setting-ai-test-box {
	display: flex;
	align-items: center;
	min-height: 28px;
	column-gap: 8px;
}

#setting-ai-test {
	position: static;
	width: auto;
	height: 24px;
	padding: 0 12px;
	background-color: var(--tab-item-background);
	color: var(--text-color);
	border: var(--tab-item-border);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
}

#setting-ai-test:hover:not(:disabled) {
	background-color: var(--tab-item-background-hover);
}

#setting-ai-test:disabled {
	opacity: 0.5;
	cursor: default;
}

#setting-ai-test-result {
	font-size: 12px;
	color: var(--text-color-unit);
	word-break: break-word;
}
</style>
