<template>
	<div class="uiElement-shared-head" />
	<DetailBox open>
		<DetailSummary>{{
			t('components.uiTextBox-properties-grid.label') || 'TextBox Properties'
		}}</DetailSummary>
		<div class="detail-grid" id="uiTextBox-properties-grid">
			<UITextBoxInputSection />
			<UITextBoxStyleSection />
		</div>
	</DetailBox>
	<div class="uiElement-shared-tail" />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { uiTextBoxPageNodes } from '@app/composables/inspector-page-nodes';
import { useUITextBoxPage } from '@app/composables/useUITextBoxPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { getUIStore } from '@app/stores/ui';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import { uiTextBoxContextKey } from './ui-text-box/context.ts';
import UITextBoxInputSection from './ui-text-box/UITextBoxInputSection.vue';
import UITextBoxStyleSection from './ui-text-box/UITextBoxStyleSection.vue';

const { t } = useI18n();

const { form, sync, onParamInput: onParamInputEvent } = useUITextBoxPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(uiTextBoxContextKey, { form, onParamInput });

const { bindInput } = useInspectorInput();

onMounted(() => {
	const uiTextBox = Inspector.uiTextBox;
	if (!uiTextBox) return;
	const elements = [
		uiTextBoxPageNodes.pickHandle('type'),
		uiTextBoxPageNodes.pickHandle('align'),
		uiTextBoxPageNodes.pickHandle('text'),
		uiTextBoxPageNodes.pickHandle('maxLength'),
		uiTextBoxPageNodes.pickHandle('number'),
		uiTextBoxPageNodes.pickHandle('min'),
		uiTextBoxPageNodes.pickHandle('max'),
		uiTextBoxPageNodes.pickHandle('decimals'),
		uiTextBoxPageNodes.pickHandle('padding'),
		uiTextBoxPageNodes.pickHandle('size'),
		uiTextBoxPageNodes.pickHandle('font'),
		uiTextBoxPageNodes.pickHandle('color'),
		uiTextBoxPageNodes.pickHandle('selectionColor'),
		uiTextBoxPageNodes.pickHandle('selectionBgColor')
	].filter((el) => el != null);
	bindInput(elements, getUIStore(), uiTextBox);

	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.uiTextBox.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.uiTextBox.reset(bridgeApi));
	sync();
});
</script>
