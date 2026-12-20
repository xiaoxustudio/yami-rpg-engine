<template>
	<div class="uiElement-shared-head" />
	<DetailBox open>
		<DetailSummary>{{
			t('components.uiText-properties-grid.label') || 'Text Properties'
		}}</DetailSummary>
		<div class="detail-grid" id="uiText-properties-grid">
			<UITextMainSection />
			<UITextEffectSection />
		</div>
	</DetailBox>
	<div class="uiElement-shared-tail" />
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, provide } from 'vue';
import { useI18n } from 'vue-i18n';
import { queryElementsByIds } from '@app/utils/dom';
import { useUITextPage } from '@app/composables/useUITextPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { getUIStore } from '@app/stores/ui';
import {
	provideUiTextPage,
	resetUiTextPage,
	type UiTextPageApi
} from '@app/composables/ui-text-page-bridge';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import { uiTextContextKey } from './ui-text/context.ts';
import UITextMainSection from './ui-text/UITextMainSection.vue';
import UITextEffectSection from './ui-text/UITextEffectSection.vue';

const { t } = useI18n();

const { form, sync, onParamInput: onParamInputEvent } = useUITextPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(uiTextContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	const uiText = Inspector.uiText;
	if (!uiText) return;
	const elements = queryElementsByIds([
		'uiText-direction',
		'uiText-horizontalAlign',
		'uiText-verticalAlign',
		'uiText-content',
		'uiText-size',
		'uiText-lineSpacing',
		'uiText-letterSpacing',
		'uiText-color',
		'uiText-font',
		'uiText-typeface',
		'uiText-effect-type',
		'uiText-effect-shadowOffsetX',
		'uiText-effect-shadowOffsetY',
		'uiText-effect-strokeWidth',
		'uiText-effect-color',
		'uiText-overflow',
		'uiText-blend'
	]);
	const sliders = queryElementsByIds([
		'uiText-size-slider',
		'uiText-lineSpacing-slider',
		'uiText-letterSpacing-slider'
	]);
	bindInput(elements, getUIStore(), uiText);
	bindSliders(sliders);

	const bridgeApi: UiTextPageApi = { sync, form };
	provideUiTextPage(bridgeApi);
	onUnmounted(() => resetUiTextPage(bridgeApi));
	sync();
});
</script>

<style lang="scss">
#uiText-content {
	height: 140px;
}

#uiText-size-slider,
#uiText-lineSpacing-slider,
#uiText-letterSpacing-slider {
	flex: 2 1 auto;
}

#uiText-size,
#uiText-lineSpacing,
#uiText-letterSpacing {
	flex: 1 1 auto;
}
</style>
