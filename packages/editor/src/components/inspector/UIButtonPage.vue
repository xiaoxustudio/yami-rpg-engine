<template>
	<div class="uiElement-shared-head" />
	<UIButtonImageSection />
	<UIButtonContentSection />
	<UIButtonSoundSection />
	<div class="uiElement-shared-tail" />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { uiButtonNodes } from '@app/composables/inspector-page-nodes';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { useUIButtonPage } from '@app/composables/useUIButtonPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { getUIStore } from '@app/stores/ui';
import { uiButtonContextKey } from './ui-button/context.ts';
import UIButtonImageSection from './ui-button/UIButtonImageSection.vue';
import UIButtonContentSection from './ui-button/UIButtonContentSection.vue';
import UIButtonSoundSection from './ui-button/UIButtonSoundSection.vue';

const { form, sync, onParamInput: onParamInputEvent } = useUIButtonPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(uiButtonContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	const uiButton = Inspector.uiButton;
	if (!uiButton) return;
	const elements = [
		uiButtonNodes.pickHandle('display'),
		uiButtonNodes.pickHandle('normalImage'),
		uiButtonNodes.pickHandle('normalClip'),
		uiButtonNodes.pickHandle('hoverImage'),
		uiButtonNodes.pickHandle('hoverClip'),
		uiButtonNodes.pickHandle('activeImage'),
		uiButtonNodes.pickHandle('activeClip'),
		uiButtonNodes.pickHandle('flip'),
		uiButtonNodes.pickHandle('border'),
		uiButtonNodes.pickHandle('imagePadding'),
		uiButtonNodes.pickHandle('imageOpacity'),
		uiButtonNodes.pickHandle('imageEffect'),
		uiButtonNodes.pickHandle('normalTint0'),
		uiButtonNodes.pickHandle('normalTint1'),
		uiButtonNodes.pickHandle('normalTint2'),
		uiButtonNodes.pickHandle('normalTint3'),
		uiButtonNodes.pickHandle('hoverTint0'),
		uiButtonNodes.pickHandle('hoverTint1'),
		uiButtonNodes.pickHandle('hoverTint2'),
		uiButtonNodes.pickHandle('hoverTint3'),
		uiButtonNodes.pickHandle('activeTint0'),
		uiButtonNodes.pickHandle('activeTint1'),
		uiButtonNodes.pickHandle('activeTint2'),
		uiButtonNodes.pickHandle('activeTint3'),
		uiButtonNodes.pickHandle('direction'),
		uiButtonNodes.pickHandle('horizontalAlign'),
		uiButtonNodes.pickHandle('verticalAlign'),
		uiButtonNodes.pickHandle('content'),
		uiButtonNodes.pickHandle('size'),
		uiButtonNodes.pickHandle('letterSpacing'),
		uiButtonNodes.pickHandle('textPadding'),
		uiButtonNodes.pickHandle('font'),
		uiButtonNodes.pickHandle('typeface'),
		uiButtonNodes.pickHandle('textEffectType'),
		uiButtonNodes.pickHandle('textEffectShadowOffsetX'),
		uiButtonNodes.pickHandle('textEffectShadowOffsetY'),
		uiButtonNodes.pickHandle('textEffectStrokeWidth'),
		uiButtonNodes.pickHandle('textEffectColor'),
		uiButtonNodes.pickHandle('normalColor'),
		uiButtonNodes.pickHandle('hoverColor'),
		uiButtonNodes.pickHandle('activeColor'),
		uiButtonNodes.pickHandle('hoverSound'),
		uiButtonNodes.pickHandle('clickSound')
	].filter((el) => el != null);
	const sliders = [
		uiButtonNodes.pickHandle('imagePaddingSlider'),
		uiButtonNodes.pickHandle('imageOpacitySlider'),
		uiButtonNodes.pickHandle('sizeSlider'),
		uiButtonNodes.pickHandle('letterSpacingSlider'),
		uiButtonNodes.pickHandle('textPaddingSlider')
	].filter((el) => el != null);
	bindInput(elements, getUIStore(), uiButton);
	bindSliders(sliders);

	const bridgeApi: PageSyncApi = { sync, form };
	inspectorPageSync.uiButton.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.uiButton.reset(bridgeApi));
	sync();
});
</script>
