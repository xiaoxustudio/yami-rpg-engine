<template>
	<ParticleLayerGeneralSection />
	<ParticleLayerAnchorSection />
	<ParticleLayerMovementSection />
	<ParticleLayerRotationSection />
	<ParticleLayerHRotationSection />
	<ParticleLayerScaleSection />
	<ParticleLayerRenderingSection />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { particleLayerPageNodes } from '@app/composables/inspector-page-nodes';
import { Inspector } from '@app/inspector/inspector.ts';
import { Particle } from '@app/particle/particle-window.ts';
import { useParticleLayerPage } from '@app/composables/useParticleLayerPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { particleLayerContextKey } from './particle-layer/context.ts';
import ParticleLayerGeneralSection from './particle-layer/ParticleLayerGeneralSection.vue';
import ParticleLayerAnchorSection from './particle-layer/ParticleLayerAnchorSection.vue';
import ParticleLayerMovementSection from './particle-layer/ParticleLayerMovementSection.vue';
import ParticleLayerRotationSection from './particle-layer/ParticleLayerRotationSection.vue';
import ParticleLayerHRotationSection from './particle-layer/ParticleLayerHRotationSection.vue';
import ParticleLayerScaleSection from './particle-layer/ParticleLayerScaleSection.vue';
import ParticleLayerRenderingSection from './particle-layer/ParticleLayerRenderingSection.vue';

const { form, sync, onParamInput: onParamInputEvent } = useParticleLayerPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(particleLayerContextKey, { form, onParamInput });

const { bindInput, bindSliders } = useInspectorInput();

onMounted(() => {
	const editor = Inspector.particleLayer;
	if (!editor) return;

	const bridgeApi: PageSyncApi = { sync, form };
	inspectorPageSync.particleLayer.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.particleLayer.reset(bridgeApi));
	const elements = [
		particleLayerPageNodes.pickHandle('name'),
		particleLayerPageNodes.pickHandle('areaType'),
		particleLayerPageNodes.pickHandle('areaX'),
		particleLayerPageNodes.pickHandle('areaY'),
		particleLayerPageNodes.pickHandle('areaWidth'),
		particleLayerPageNodes.pickHandle('areaHeight'),
		particleLayerPageNodes.pickHandle('areaRadius'),
		particleLayerPageNodes.pickHandle('count'),
		particleLayerPageNodes.pickHandle('delay'),
		particleLayerPageNodes.pickHandle('interval'),
		particleLayerPageNodes.pickHandle('lifetime'),
		particleLayerPageNodes.pickHandle('lifetimeDev'),
		particleLayerPageNodes.pickHandle('fadeout'),
		particleLayerPageNodes.pickHandle('anchorX0'),
		particleLayerPageNodes.pickHandle('anchorX1'),
		particleLayerPageNodes.pickHandle('anchorY0'),
		particleLayerPageNodes.pickHandle('anchorY1'),
		particleLayerPageNodes.pickHandle('anchorSpeedX0'),
		particleLayerPageNodes.pickHandle('anchorSpeedX1'),
		particleLayerPageNodes.pickHandle('anchorSpeedY0'),
		particleLayerPageNodes.pickHandle('anchorSpeedY1'),
		particleLayerPageNodes.pickHandle('movementAngle0'),
		particleLayerPageNodes.pickHandle('movementAngle1'),
		particleLayerPageNodes.pickHandle('movementSpeed0'),
		particleLayerPageNodes.pickHandle('movementSpeed1'),
		particleLayerPageNodes.pickHandle('movementAccelAngle0'),
		particleLayerPageNodes.pickHandle('movementAccelAngle1'),
		particleLayerPageNodes.pickHandle('movementAccel0'),
		particleLayerPageNodes.pickHandle('movementAccel1'),
		particleLayerPageNodes.pickHandle('rotationAngle0'),
		particleLayerPageNodes.pickHandle('rotationAngle1'),
		particleLayerPageNodes.pickHandle('rotationSpeed0'),
		particleLayerPageNodes.pickHandle('rotationSpeed1'),
		particleLayerPageNodes.pickHandle('rotationAccel0'),
		particleLayerPageNodes.pickHandle('rotationAccel1'),
		particleLayerPageNodes.pickHandle('hRotationRadius0'),
		particleLayerPageNodes.pickHandle('hRotationRadius1'),
		particleLayerPageNodes.pickHandle('hRotationExpansionSpeed0'),
		particleLayerPageNodes.pickHandle('hRotationExpansionSpeed1'),
		particleLayerPageNodes.pickHandle('hRotationExpansionAccel0'),
		particleLayerPageNodes.pickHandle('hRotationExpansionAccel1'),
		particleLayerPageNodes.pickHandle('hRotationAngle0'),
		particleLayerPageNodes.pickHandle('hRotationAngle1'),
		particleLayerPageNodes.pickHandle('hRotationAngularSpeed0'),
		particleLayerPageNodes.pickHandle('hRotationAngularSpeed1'),
		particleLayerPageNodes.pickHandle('hRotationAngularAccel0'),
		particleLayerPageNodes.pickHandle('hRotationAngularAccel1'),
		particleLayerPageNodes.pickHandle('scaleFactor0'),
		particleLayerPageNodes.pickHandle('scaleFactor1'),
		particleLayerPageNodes.pickHandle('scaleSpeed0'),
		particleLayerPageNodes.pickHandle('scaleSpeed1'),
		particleLayerPageNodes.pickHandle('scaleAccel0'),
		particleLayerPageNodes.pickHandle('scaleAccel1'),
		particleLayerPageNodes.pickHandle('image'),
		particleLayerPageNodes.pickHandle('blend'),
		particleLayerPageNodes.pickHandle('light'),
		particleLayerPageNodes.pickHandle('sort'),
		particleLayerPageNodes.pickHandle('spriteMode'),
		particleLayerPageNodes.pickHandle('spriteHframes'),
		particleLayerPageNodes.pickHandle('spriteVframes'),
		particleLayerPageNodes.pickHandle('spriteInterval'),
		particleLayerPageNodes.pickHandle('colorMode'),
		particleLayerPageNodes.pickHandle('colorRgba0'),
		particleLayerPageNodes.pickHandle('colorRgba1'),
		particleLayerPageNodes.pickHandle('colorRgba2'),
		particleLayerPageNodes.pickHandle('colorRgba3'),
		particleLayerPageNodes.pickHandle('colorMin0'),
		particleLayerPageNodes.pickHandle('colorMin1'),
		particleLayerPageNodes.pickHandle('colorMin2'),
		particleLayerPageNodes.pickHandle('colorMin3'),
		particleLayerPageNodes.pickHandle('colorMax0'),
		particleLayerPageNodes.pickHandle('colorMax1'),
		particleLayerPageNodes.pickHandle('colorMax2'),
		particleLayerPageNodes.pickHandle('colorMax3'),
		particleLayerPageNodes.pickHandle('colorEasingId'),
		particleLayerPageNodes.pickHandle('colorStartMin0'),
		particleLayerPageNodes.pickHandle('colorStartMin1'),
		particleLayerPageNodes.pickHandle('colorStartMin2'),
		particleLayerPageNodes.pickHandle('colorStartMin3'),
		particleLayerPageNodes.pickHandle('colorStartMax0'),
		particleLayerPageNodes.pickHandle('colorStartMax1'),
		particleLayerPageNodes.pickHandle('colorStartMax2'),
		particleLayerPageNodes.pickHandle('colorStartMax3'),
		particleLayerPageNodes.pickHandle('colorEndMin0'),
		particleLayerPageNodes.pickHandle('colorEndMin1'),
		particleLayerPageNodes.pickHandle('colorEndMin2'),
		particleLayerPageNodes.pickHandle('colorEndMin3'),
		particleLayerPageNodes.pickHandle('colorEndMax0'),
		particleLayerPageNodes.pickHandle('colorEndMax1'),
		particleLayerPageNodes.pickHandle('colorEndMax2'),
		particleLayerPageNodes.pickHandle('colorEndMax3'),
		particleLayerPageNodes.pickHandle('colorTint0'),
		particleLayerPageNodes.pickHandle('colorTint1'),
		particleLayerPageNodes.pickHandle('colorTint2'),
		particleLayerPageNodes.pickHandle('colorTint3')
	].filter((el) => el != null);
	const sliders = [
		particleLayerPageNodes.pickHandle('colorTint0Slider'),
		particleLayerPageNodes.pickHandle('colorTint1Slider'),
		particleLayerPageNodes.pickHandle('colorTint2Slider'),
		particleLayerPageNodes.pickHandle('colorTint3Slider')
	].filter((el) => el != null);
	bindInput(elements, editor, Particle as { history: unknown });
	bindSliders(sliders);

	sync();
});
</script>
