<template>
	<SceneAnimationPropertiesSection />
	<SceneAnimationMetaSection />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { sceneAnimationPageNodes } from '@app/composables/inspector-page-nodes';
import { useSceneAnimationPage } from '@app/composables/useSceneAnimationPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { sceneAnimationContextKey } from './scene-animation/context.ts';
import SceneAnimationPropertiesSection from './scene-animation/SceneAnimationPropertiesSection.vue';
import SceneAnimationMetaSection from './scene-animation/SceneAnimationMetaSection.vue';

const { form, sync, onParamInput: onParamInputEvent } = useSceneAnimationPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(sceneAnimationContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	const editor = Inspector.sceneAnimation;
	if (!editor) return;
	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.sceneAnimation.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.sceneAnimation.reset(bridgeApi));
	const elements = [
		sceneAnimationPageNodes.pickHandle('name'),
		sceneAnimationPageNodes.pickHandle('animationId'),
		sceneAnimationPageNodes.pickHandle('motion'),
		sceneAnimationPageNodes.pickHandle('rotatable'),
		sceneAnimationPageNodes.pickHandle('x'),
		sceneAnimationPageNodes.pickHandle('y'),
		sceneAnimationPageNodes.pickHandle('angle'),
		sceneAnimationPageNodes.pickHandle('scale'),
		sceneAnimationPageNodes.pickHandle('speed'),
		sceneAnimationPageNodes.pickHandle('opacity'),
		sceneAnimationPageNodes.pickHandle('priority')
	].filter((el) => el != null);
	const sliders = [
		sceneAnimationPageNodes.pickHandle('angleSlider'),
		sceneAnimationPageNodes.pickHandle('scaleSlider'),
		sceneAnimationPageNodes.pickHandle('speedSlider'),
		sceneAnimationPageNodes.pickHandle('opacitySlider'),
		sceneAnimationPageNodes.pickHandle('prioritySlider')
	].filter((el) => el != null);
	bindInput(elements, editor, Scene);
	bindSliders(sliders);

	sync();
});
</script>

<style lang="scss">
#sceneAnimation-angle-slider,
#sceneAnimation-scale-slider,
#sceneAnimation-speed-slider,
#sceneAnimation-opacity-slider,
#sceneAnimation-priority-slider {
	flex: 2 1 auto;
}

#sceneAnimation-angle,
#sceneAnimation-scale,
#sceneAnimation-speed,
#sceneAnimation-opacity,
#sceneAnimation-priority {
	flex: 1 1 auto;
}
</style>
