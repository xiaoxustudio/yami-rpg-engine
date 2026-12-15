<template>
	<SceneLightPropertiesSection />
	<SceneLightMetaSection />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { sceneLightNodes } from '@app/composables/inspector-page-nodes';
import { useSceneLightPage } from '@app/composables/useSceneLightPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { sceneLightContextKey } from './scene-light/context.ts';
import SceneLightPropertiesSection from './scene-light/SceneLightPropertiesSection.vue';
import SceneLightMetaSection from './scene-light/SceneLightMetaSection.vue';

const { form, sync, onParamInput: onParamInputEvent } = useSceneLightPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(sceneLightContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	const editor = Inspector.sceneLight;
	if (!editor) return;
	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.sceneLight.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.sceneLight.reset(bridgeApi));
	try {
		const elements = [
			sceneLightNodes.pickHandle('name'),
			sceneLightNodes.pickHandle('type'),
			sceneLightNodes.pickHandle('blend'),
			sceneLightNodes.pickHandle('x'),
			sceneLightNodes.pickHandle('y'),
			sceneLightNodes.pickHandle('range'),
			sceneLightNodes.pickHandle('intensity'),
			sceneLightNodes.pickHandle('mask'),
			sceneLightNodes.pickHandle('anchorX'),
			sceneLightNodes.pickHandle('anchorY'),
			sceneLightNodes.pickHandle('width'),
			sceneLightNodes.pickHandle('height'),
			sceneLightNodes.pickHandle('angle'),
			sceneLightNodes.pickHandle('red'),
			sceneLightNodes.pickHandle('green'),
			sceneLightNodes.pickHandle('blue'),
			sceneLightNodes.pickHandle('direct')
		].filter((el) => el != null);
		const sliders = [
			sceneLightNodes.pickHandle('rangeSlider'),
			sceneLightNodes.pickHandle('intensitySlider'),
			sceneLightNodes.pickHandle('anchorXSlider'),
			sceneLightNodes.pickHandle('anchorYSlider'),
			sceneLightNodes.pickHandle('widthSlider'),
			sceneLightNodes.pickHandle('heightSlider'),
			sceneLightNodes.pickHandle('angleSlider'),
			sceneLightNodes.pickHandle('redSlider'),
			sceneLightNodes.pickHandle('greenSlider'),
			sceneLightNodes.pickHandle('blueSlider'),
			sceneLightNodes.pickHandle('directSlider')
		].filter((el) => el != null);
		bindInput(elements, editor, Scene);
		bindSliders(sliders);
	} catch (e) {
		console.warn('[SceneLightPage] init skipped:', (e as Error)?.message);
	}

	sync();
});
</script>

<style lang="scss">
#sceneLight-range-slider,
#sceneLight-intensity-slider,
#sceneLight-anchorX-slider,
#sceneLight-anchorY-slider,
#sceneLight-width-slider,
#sceneLight-height-slider,
#sceneLight-angle-slider,
#sceneLight-red-slider,
#sceneLight-green-slider,
#sceneLight-blue-slider,
#sceneLight-direct-slider {
	flex: 2 1 auto;
}

#sceneLight-range,
#sceneLight-intensity,
#sceneLight-anchorX,
#sceneLight-anchorY,
#sceneLight-width,
#sceneLight-height,
#sceneLight-angle,
#sceneLight-red,
#sceneLight-green,
#sceneLight-blue,
#sceneLight-direct {
	flex: 1 1 auto;
}
</style>
