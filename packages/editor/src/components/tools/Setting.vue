<template>
	<WindowFrame id="setting" ref="frame" @confirm="onConfirm">
		<template #title
			><TitleBar id="setting-title"
				>{{ t('components.setting.title') }}
				<div class="maximize" />
				<div class="close" /> </TitleBar
		></template>

		<div id="setting-layout">
			<YMSettingsNav id="setting-nav" v-model="activeSection" :groups="navGroups" />
			<YMSettingsContent id="setting-content">
				<section v-show="activeSection === 'server'" id="setting-pane-server">
					<div class="text setting-title" id="setting-title-server">
						{{ t('components.setting-title-server.content') }}
					</div>
					<div class="grid-box">
						<div class="text">{{ t('components.setting-server-port.label') }}</div>
						<NumberBox
							:label="t('components.setting-server-port.label')"
							id="setting-server-port"
							v-tip="t('components.setting-server-port.tip')"
							min="0"
							max="65535"
						/>
						<div class="text">{{ t('components.setting-server-auto.label') }}</div>
						<CheckBox
							id="setting-server-auto"
							v-tip="t('components.setting-server-auto.tip')"
							class="standard"
						/>
					</div>
				</section>

				<section v-show="activeSection === 'ai'" id="setting-pane-ai">
					<div class="text setting-title" id="setting-title-ai">
						{{ t('components.setting-title-ai.content') }}
					</div>
					<div class="grid-box">
						<div class="text">{{ t('components.setting-ai-provider.label') }}</div>
						<SelectBox
							:label="t('components.setting-ai-provider.label')"
							id="setting-ai-provider"
							v-tip="t('components.setting-ai-provider.tip')"
						/>
						<div class="text">{{ t('components.setting-ai-baseUrl.label') }}</div>
						<TextBox
							:label="t('components.setting-ai-baseUrl.label')"
							id="setting-ai-baseUrl"
							v-tip="t('components.setting-ai-baseUrl.tip')"
						/>
						<div class="text">{{ t('components.setting-ai-model.label') }}</div>
						<TextBox
							:label="t('components.setting-ai-model.label')"
							id="setting-ai-model"
							v-tip="t('components.setting-ai-model.tip')"
						/>
						<div class="text">{{ t('components.setting-ai-apiKey.label') }}</div>
						<TextBox
							:label="t('components.setting-ai-apiKey.label')"
							id="setting-ai-apiKey"
							v-tip="t('components.setting-ai-apiKey.tip')"
						/>
						<div class="text">{{ t('components.setting-ai-maxTokens.label') }}</div>
						<NumberBox
							:label="t('components.setting-ai-maxTokens.label')"
							id="setting-ai-maxTokens"
							v-tip="t('components.setting-ai-maxTokens.tip')"
							:min="1"
							:max="100000"
						/>
						<div class="text">{{ t('components.setting-ai-temperature.label') }}</div>
						<NumberBox
							:label="t('components.setting-ai-temperature.label')"
							id="setting-ai-temperature"
							v-tip="t('components.setting-ai-temperature.tip')"
							:min="0"
							:max="2"
							:step="0.1"
							:decimals="2"
						/>
						<div class="text">
							{{ t('components.setting-ai-reasoningEffort.label') }}
						</div>
						<SelectBox
							:label="t('components.setting-ai-reasoningEffort.label')"
							id="setting-ai-reasoningEffort"
							v-tip="t('components.setting-ai-reasoningEffort.tip')"
						/>
						<div class="text">{{ t('components.setting-ai-timeoutMs.label') }}</div>
						<NumberBox
							:label="t('components.setting-ai-timeoutMs.label')"
							id="setting-ai-timeoutMs"
							v-tip="t('components.setting-ai-timeoutMs.tip')"
							:min="1000"
							:max="600000"
							:step="1000"
						/>
						<div class="text">{{ t('components.setting-ai-stream.label') }}</div>
						<CheckBox
							id="setting-ai-stream"
							v-tip="t('components.setting-ai-stream.tip')"
							class="standard"
						/>
						<div class="text">
							{{ t('components.setting-ai-allowEventContext.label') }}
						</div>
						<CheckBox
							id="setting-ai-allowEventContext"
							v-tip="t('components.setting-ai-allowEventContext.tip')"
							class="standard"
						/>
						<div class="text">
							{{ t('components.setting-ai-systemPromptExtra.label') }}
						</div>
						<TextBox
							:label="t('components.setting-ai-systemPromptExtra.label')"
							id="setting-ai-systemPromptExtra"
							v-tip="t('components.setting-ai-systemPromptExtra.tip')"
						/>
						<div class="text">{{ t('components.setting-ai-autoApply.label') }}</div>
						<CheckBox
							id="setting-ai-autoApply"
							v-tip="t('components.setting-ai-autoApply.tip')"
							class="standard"
						/>
						<div class="text">
							{{ t('components.setting-ai-autoResourceIndex.label') }}
						</div>
						<CheckBox
							id="setting-ai-autoResourceIndex"
							v-tip="t('components.setting-ai-autoResourceIndex.tip')"
							class="standard"
						/>
						<div class="text">
							{{ t('components.setting-ai-keepFloatingBall.label') }}
						</div>
						<CheckBox
							id="setting-ai-keepFloatingBall"
							v-tip="t('components.setting-ai-keepFloatingBall.tip')"
							class="standard"
						/>
						<div class="text">
							{{ t('components.setting-ai-resourceIndex.label') }}
						</div>
						<div id="setting-ai-resourceIndex-box">
							<span id="setting-ai-resourceIndex-status">{{ indexStatusText }}</span>
							<button
								id="setting-ai-resourceIndex-build"
								type="button"
								:disabled="indexing"
								@click="onBuildResourceIndex"
							>
								{{ t('components.setting-ai-resourceIndex-build.content') }}
							</button>
						</div>
						<div class="text">{{ t('components.setting-ai-connection.label') }}</div>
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
					</div>
				</section>

				<section v-show="activeSection === 'apkbuild'" id="setting-pane-apkbuild">
					<div class="text setting-title" id="setting-title-apkbuild">
						{{ t('components.setting-title-apkbuild.content') }}
					</div>
					<div class="grid-box">
						<div class="text">
							{{ t('components.setting-apkbuild-outputDir.label') }}
						</div>
						<TextBox
							:label="t('components.setting-apkbuild-outputDir.label')"
							id="setting-apkbuild-outputDir"
							v-tip="t('components.setting-apkbuild-outputDir.tip')"
						/>
						<div class="text">
							{{ t('components.setting-apkbuild-newApkPath.label') }}
						</div>
						<TextBox
							:label="t('components.setting-apkbuild-newApkPath.label')"
							id="setting-apkbuild-newApkPath"
							v-tip="t('components.setting-apkbuild-newApkPath.tip')"
						/>
						<div class="text">
							{{ t('components.setting-apkbuild-apktoolPath.label') }}
						</div>
						<TextBox
							:label="t('components.setting-apkbuild-apktoolPath.label')"
							id="setting-apkbuild-apktoolPath"
							v-tip="t('components.setting-apkbuild-apktoolPath.tip')"
						/>
					</div>
				</section>

				<section v-show="activeSection === 'signed'" id="setting-pane-signed">
					<div class="text setting-title" id="setting-title-signed">
						{{ t('components.setting-title-signed.content') }}
					</div>
					<div class="grid-box">
						<div class="text">{{ t('components.setting-signed-jksPath.label') }}</div>
						<TextBox
							:label="t('components.setting-signed-jksPath.label')"
							id="setting-signed-jksPath"
							v-tip="t('components.setting-signed-jksPath.tip')"
						/>
						<div class="text">
							{{ t('components.setting-signed-keyStorePassword.label') }}
						</div>
						<TextBox
							:label="t('components.setting-signed-keyStorePassword.label')"
							id="setting-signed-keyStorePassword"
							v-tip="t('components.setting-signed-keyStorePassword.tip')"
						/>
						<div class="text">{{ t('components.setting-signed-keyAlias.label') }}</div>
						<TextBox
							:label="t('components.setting-signed-keyAlias.label')"
							id="setting-signed-keyAlias"
							v-tip="t('components.setting-signed-keyAlias.tip')"
						/>
						<div class="text">
							{{ t('components.setting-signed-keyPassword.label') }}
						</div>
						<TextBox
							:label="t('components.setting-signed-keyPassword.label')"
							id="setting-signed-keyPassword"
							v-tip="t('components.setting-signed-keyPassword.tip')"
						/>
						<div class="text">
							{{ t('components.setting-signed-apksignerPath.label') }}
						</div>
						<TextBox
							:label="t('components.setting-signed-apksignerPath.label')"
							id="setting-signed-apksignerPath"
							v-tip="t('components.setting-signed-apksignerPath.tip')"
						/>
						<div class="text">
							{{ t('components.setting-signed-zipalignPath.label') }}
						</div>
						<TextBox
							:label="t('components.setting-signed-zipalignPath.label')"
							id="setting-signed-zipalignPath"
							v-tip="t('components.setting-signed-zipalignPath.tip')"
						/>
						<div class="text">
							{{ t('components.setting-signed-signedApkPath.label') }}
						</div>
						<TextBox
							:label="t('components.setting-signed-signedApkPath.label')"
							id="setting-signed-signedApkPath"
							v-tip="t('components.setting-signed-signedApkPath.tip')"
						/>
					</div>
				</section>

				<section v-show="activeSection === 'other'" id="setting-pane-other">
					<div class="text setting-title" id="setting-title-other">
						{{ t('components.setting-title-other.content') }}
					</div>
					<div class="grid-box">
						<div class="text">
							{{ t('components.setting-other-copyAsTextKeepEmptyLine.label') }}
						</div>
						<CheckBox
							id="setting-other-copyAsTextKeepEmptyLine"
							v-tip="t('components.setting-other-copyAsTextKeepEmptyLine.tip')"
							class="standard"
						/>
						<div class="text">
							{{ t('components.setting-other-browserSearchHistoryLimit.label') }}
						</div>
						<SelectBox
							:label="t('components.setting-other-browserSearchHistoryLimit.label')"
							id="setting-other-browserSearchHistoryLimit"
							v-tip="t('components.setting-other-browserSearchHistoryLimit.tip')"
						/>
						<div class="text">
							{{ t('components.setting-other-rejectIncompatibleResource.label') }}
						</div>
						<CheckBox
							id="setting-other-rejectIncompatibleResource"
							v-tip="t('components.setting-other-rejectIncompatibleResource.tip')"
							class="standard"
						/>
					</div>
				</section>

				<section v-show="activeSection === 'recent'" id="setting-pane-recent">
					<div class="text setting-title" id="setting-title-recent"></div>
					<div class="grid-box">
						<div class="text" id="setting-recent-statsMode-label" />
						<SelectBox id="setting-recent-statsMode" />
					</div>
				</section>

				<section v-show="activeSection === 'github'" id="setting-pane-github">
					<div class="text setting-title" id="setting-title-github">
						{{ t('components.setting-title-github.content') }}
					</div>
					<div class="grid-box">
						<div class="text">
							{{ t('components.setting-github-accelerationNode.label') }}
						</div>
						<SelectBox
							:label="t('components.setting-github-accelerationNode.label')"
							id="setting-github-accelerationNode"
							v-tip="t('components.setting-github-accelerationNode.tip')"
						/>
					</div>
				</section>

				<section v-show="activeSection === 'startup'" id="setting-pane-startup">
					<div class="text setting-title" id="setting-title-startup"></div>
					<div class="grid-box">
						<div class="text" id="setting-startup-loadTiming-label" />
						<SelectBox
							id="setting-startup-loadTiming"
							v-tip="t('components.setting-startup-loadTiming.tip')"
						/>
					</div>
				</section>

				<section v-show="activeSection === 'update'" id="setting-pane-update">
					<div class="text setting-title" id="setting-title-update"></div>
					<div class="grid-box">
						<div class="text" id="setting-update-checkOnStart-label" />
						<CheckBox id="setting-update-checkOnStart" class="standard" />
					</div>
				</section>
			</YMSettingsContent>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { Window } from '@app/tools/window-object.ts';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
	provideSettingWindowBridge,
	resetSettingWindowBridge
} from '@app/composables/setting-window-bridge';
import { useI18n } from 'vue-i18n';
import { YMSettingsContent, YMSettingsNav, type SettingsNavGroup } from '@yami/ui-kit';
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

import { elementOf } from '@app/utils/element-utils';
import type { ControlApi } from '@app/composables/control-refs';
const onConfirm = () => {
	Window.close?.('setting');
};

const { t } = useI18n();

const frame = ref<InstanceType<typeof WindowFrame> | null>(null);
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

onMounted(() => {
	const api = {
		frame: () => elementOf(frame.value) as HTMLElement | null,
		windowFrame: () => (frame.value as unknown as ControlApi | null) ?? null,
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
