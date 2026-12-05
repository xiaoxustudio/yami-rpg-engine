<template>
	<SceneTilemapPropertiesSection />
	<SceneTilemapMetaSection />
</template>

<script setup lang="ts">
import { onMounted, provide, onUnmounted } from 'vue';
import { sceneTilemapPageNodes } from '@app/composables/inspector-page-nodes';
import { useSceneTilemapPage } from '@app/composables/useSceneTilemapPage';
import { useInspectorInput } from '@app/composables/useInspectorInput';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { sceneTilemapContextKey } from './scene-tilemap/context.ts';
import SceneTilemapPropertiesSection from './scene-tilemap/SceneTilemapPropertiesSection.vue';
import SceneTilemapMetaSection from './scene-tilemap/SceneTilemapMetaSection.vue';

const { form, sync, onParamInput: onParamInputEvent } = useSceneTilemapPage();

const onParamInput = (value: unknown): void => {
	onParamInputEvent(value as Event);
};

provide(sceneTilemapContextKey, { form, onParamInput });

const { bindInput } = useInspectorInput();

onMounted(() => {
	const editor = Inspector.sceneTilemap;
	if (!editor) return;
	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.sceneTilemap.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.sceneTilemap.reset(bridgeApi));
	const elements = [
		sceneTilemapPageNodes.pickHandle('name'),
		sceneTilemapPageNodes.pickHandle('layer'),
		sceneTilemapPageNodes.pickHandle('order'),
		sceneTilemapPageNodes.pickHandle('light'),
		sceneTilemapPageNodes.pickHandle('blend'),
		sceneTilemapPageNodes.pickHandle('x'),
		sceneTilemapPageNodes.pickHandle('y'),
		sceneTilemapPageNodes.pickHandle('anchorX'),
		sceneTilemapPageNodes.pickHandle('anchorY'),
		sceneTilemapPageNodes.pickHandle('offsetX'),
		sceneTilemapPageNodes.pickHandle('offsetY'),
		sceneTilemapPageNodes.pickHandle('parallaxFactorX'),
		sceneTilemapPageNodes.pickHandle('parallaxFactorY'),
		sceneTilemapPageNodes.pickHandle('opacity')
	].filter((el) => el != null);
	bindInput(elements, editor, Scene);

	sync();
});
</script>
