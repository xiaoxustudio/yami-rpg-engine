<template>
	<SceneParallaxGeneralSection />
	<SceneParallaxTransformSection />
	<SceneParallaxMetaSection />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { sceneParallaxPageNodes } from '@app/composables/inspector-page-nodes';
import { useSceneParallaxPage } from '@app/composables/useSceneParallaxPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { sceneParallaxContextKey } from './scene-parallax/context.ts';
import SceneParallaxGeneralSection from './scene-parallax/SceneParallaxGeneralSection.vue';
import SceneParallaxTransformSection from './scene-parallax/SceneParallaxTransformSection.vue';
import SceneParallaxMetaSection from './scene-parallax/SceneParallaxMetaSection.vue';

const { form, sync, onParamInput: onParamInputEvent } = useSceneParallaxPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(sceneParallaxContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	const editor = Inspector.sceneParallax;
	if (!editor) return;
	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.sceneParallax.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.sceneParallax.reset(bridgeApi));
	const elements = [
		sceneParallaxPageNodes.pickHandle('name'),
		sceneParallaxPageNodes.pickHandle('image'),
		sceneParallaxPageNodes.pickHandle('layer'),
		sceneParallaxPageNodes.pickHandle('order'),
		sceneParallaxPageNodes.pickHandle('light'),
		sceneParallaxPageNodes.pickHandle('blend'),
		sceneParallaxPageNodes.pickHandle('opacity'),
		sceneParallaxPageNodes.pickHandle('x'),
		sceneParallaxPageNodes.pickHandle('y'),
		sceneParallaxPageNodes.pickHandle('scaleX'),
		sceneParallaxPageNodes.pickHandle('scaleY'),
		sceneParallaxPageNodes.pickHandle('repeatX'),
		sceneParallaxPageNodes.pickHandle('repeatY'),
		sceneParallaxPageNodes.pickHandle('anchorX'),
		sceneParallaxPageNodes.pickHandle('anchorY'),
		sceneParallaxPageNodes.pickHandle('offsetX'),
		sceneParallaxPageNodes.pickHandle('offsetY'),
		sceneParallaxPageNodes.pickHandle('parallaxFactorX'),
		sceneParallaxPageNodes.pickHandle('parallaxFactorY'),
		sceneParallaxPageNodes.pickHandle('shiftSpeedX'),
		sceneParallaxPageNodes.pickHandle('shiftSpeedY'),
		sceneParallaxPageNodes.pickHandle('tint0'),
		sceneParallaxPageNodes.pickHandle('tint1'),
		sceneParallaxPageNodes.pickHandle('tint2'),
		sceneParallaxPageNodes.pickHandle('tint3')
	].filter((el) => el != null);
	const sliders = [
		sceneParallaxPageNodes.pickHandle('tint0Slider'),
		sceneParallaxPageNodes.pickHandle('tint1Slider'),
		sceneParallaxPageNodes.pickHandle('tint2Slider'),
		sceneParallaxPageNodes.pickHandle('tint3Slider')
	].filter((el) => el != null);
	bindInput(elements, editor, Scene);
	bindSliders(sliders);

	sync();
});
</script>

<style lang="scss">
#sceneParallax-tint-0-slider,
#sceneParallax-tint-1-slider,
#sceneParallax-tint-2-slider,
#sceneParallax-tint-3-slider {
	flex: 2 1 auto;
}

#sceneParallax-tint-0,
#sceneParallax-tint-1,
#sceneParallax-tint-2,
#sceneParallax-tint-3 {
	flex: 1 1 auto;
}
</style>
