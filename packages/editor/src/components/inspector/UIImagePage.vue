<template>
	<div class="uiElement-shared-head" />
	<UIImagePropertiesSection />
	<div class="uiElement-shared-tail" />
	<Teleport :to="headTarget" :disabled="!headTarget">
		<UIImageGeneralSection />
		<UIImageTransformSection />
	</Teleport>
	<Teleport :to="tailTarget" :disabled="!tailTarget">
		<DetailBox id="uiElement-events-group" :ref="bind('uiElement-events-group')" open>
			<DetailSummary>{{ t('components.uiElement-events.label') || 'Events' }}</DetailSummary>
			<ParamList
				id="uiElement-events"
				v-tip="t('components.uiElement-events.tip')"
				:ref="bind('uiElement-events')"
				class="inspector-list"
				filter="element"
				flexible
			></ParamList>
		</DetailBox>
		<DetailBox id="uiElement-scripts-group" :ref="bind('uiElement-scripts-group')" open>
			<DetailSummary>{{
				t('components.uiElement-scripts.label') || 'Scripts'
			}}</DetailSummary>
			<ParamList
				id="uiElement-scripts"
				v-tip="t('components.uiElement-scripts.tip')"
				:ref="bind('uiElement-scripts')"
				class="inspector-list"
				flexible
			></ParamList>
		</DetailBox>
		<ParameterPane
			id="uiElement-parameter-pane"
			:ref="bind('uiElement-parameter-pane')"
		></ParameterPane>
	</Teleport>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, provide, ref } from 'vue';
import {
	UI_ELEMENT_CONTROLS_KEY,
	createControlBinder,
	provideUiElementControls,
	resetUiElementControls,
	type UiElementControlTable
} from '@app/composables/ui-element-page-controls';
import { useI18n } from 'vue-i18n';
import { inspectorPanelNodes } from '@app/composables/page-shell-nodes';
import { uiImagePageNodes } from '@app/composables/inspector-page-nodes';
import { useUIImagePage } from '@app/composables/useUIImagePage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { off, on } from '@app/utils/element-utils';
import { getUIStore } from '@app/stores/ui';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import ParamList from '@app/components/common/ParamList.vue';
import ParameterPane from '@app/components/common/ParameterPane.vue';
import { uiImageContextKey } from './ui-image/context.ts';
import UIImageGeneralSection from './ui-image/UIImageGeneralSection.vue';
import UIImageTransformSection from './ui-image/UIImageTransformSection.vue';
import UIImagePropertiesSection from './ui-image/UIImagePropertiesSection.vue';

/** 页面建表：section 往里填，单例按 key 读。 */
const controls: UiElementControlTable = {};
provide(UI_ELEMENT_CONTROLS_KEY, controls);
const bind = createControlBinder(controls);

const { t } = useI18n();

interface InspectorPageManagerElement extends HTMLElement {
	active?: HTMLElement | null;
}

const headTarget = ref<HTMLElement | null>(null);
const tailTarget = ref<HTMLElement | null>(null);

const getPageManager = (): InspectorPageManagerElement | null =>
	(Inspector.manager as InspectorPageManagerElement | null) ??
	(inspectorPanelNodes
		.pickHandle('pageManager')
		?.element() as InspectorPageManagerElement | null);

const refreshLists = (): void => {
	controls['uiElement-events']?.update?.();
	controls['uiElement-scripts']?.update?.();
};

const updateTargets = (): void => {
	const manager = getPageManager();
	const page =
		manager?.active ??
		(manager?.querySelector('.page-frame.visible') as HTMLElement | null) ??
		null;
	headTarget.value =
		(page?.querySelector('.uiElement-shared-head') as HTMLElement | null) ?? null;
	tailTarget.value =
		(page?.querySelector('.uiElement-shared-tail') as HTMLElement | null) ?? null;
	void nextTick(refreshLists);
};

const { form, sync, onParamInput: onParamInputEvent } = useUIImagePage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(uiImageContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	provideUiElementControls(controls);
	onUnmounted(() => resetUiElementControls(controls));
	const manager = getPageManager();
	if (manager) {
		on(manager, 'switch', updateTargets);
		onUnmounted(() => off(manager, 'switch', updateTargets));
	}
	updateTargets();
	void nextTick(updateTargets);
	const uiImage = Inspector.uiImage;
	if (!uiImage) return;
	const elements = [
		uiImagePageNodes.pickHandle('image'),
		uiImagePageNodes.pickHandle('display'),
		uiImagePageNodes.pickHandle('flip'),
		uiImagePageNodes.pickHandle('blend'),
		uiImagePageNodes.pickHandle('shiftX'),
		uiImagePageNodes.pickHandle('shiftY'),
		uiImagePageNodes.pickHandle('clip'),
		uiImagePageNodes.pickHandle('border'),
		uiImagePageNodes.pickHandle('tint0'),
		uiImagePageNodes.pickHandle('tint1'),
		uiImagePageNodes.pickHandle('tint2'),
		uiImagePageNodes.pickHandle('tint3')
	].filter((el) => el != null);
	const sliders = [
		uiImagePageNodes.pickHandle('tint0Slider'),
		uiImagePageNodes.pickHandle('tint1Slider'),
		uiImagePageNodes.pickHandle('tint2Slider'),
		uiImagePageNodes.pickHandle('tint3Slider')
	].filter((el) => el != null);
	bindInput(elements, getUIStore(), uiImage);
	bindSliders(sliders);

	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.uiImage.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.uiImage.reset(bridgeApi));
	sync();
});
</script>

<style lang="scss">
.page-frame > .uiElement-shared-head,
.page-frame > .uiElement-shared-tail {
	display: contents;
}

#uiImage-tint-0-slider,
#uiImage-tint-1-slider,
#uiImage-tint-2-slider,
#uiImage-tint-3-slider {
	flex: 2 1 auto;
}

#uiImage-tint-0,
#uiImage-tint-1,
#uiImage-tint-2,
#uiImage-tint-3 {
	flex: 1 1 auto;
}
</style>
