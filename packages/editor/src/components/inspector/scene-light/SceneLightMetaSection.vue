<template>
	<DetailBox open>
		<DetailSummary>{{
			t('components.sceneLight-conditions.label') || 'Conditions'
		}}</DetailSummary>
		<ParamList
			id="sceneLight-conditions"
			v-tip="t('components.sceneLight-conditions.tip')"
			ref="elConditions"
			class="inspector-list"
			flexible
		></ParamList>
	</DetailBox>
	<DetailBox open>
		<DetailSummary>{{ t('components.sceneLight-events.label') || 'Events' }}</DetailSummary>
		<ParamList
			id="sceneLight-events"
			v-tip="t('components.sceneLight-events.tip')"
			ref="elEvents"
			class="inspector-list"
			filter="light"
			flexible
		></ParamList>
	</DetailBox>
	<DetailBox open>
		<DetailSummary>{{ t('components.sceneLight-scripts.label') || 'Scripts' }}</DetailSummary>
		<ParamList
			id="sceneLight-scripts"
			v-tip="t('components.sceneLight-scripts.tip')"
			ref="elScripts"
			class="inspector-list"
			flexible
		></ParamList>
	</DetailBox>
	<ParameterPane id="sceneLight-parameter-pane" ref="elParameterPane"></ParameterPane>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { sceneLightNodes } from '@app/composables/inspector-scene-nodes';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { ConditionListInterface } from '@app/tools/condition-list.ts';
import { EventListInterface } from '@app/tools/event-list.ts';
import { ScriptListInterface } from '@app/tools/script-list.ts';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import ParamList from '@app/components/common/ParamList.vue';
import ParameterPane from '@app/components/common/ParameterPane.vue';

import { on } from '@app/utils/element-utils';
const { t } = useI18n();

const elConditions = ref<InstanceType<typeof ParamList> | null>(null);
const elEvents = ref<InstanceType<typeof ParamList> | null>(null);
const elScripts = ref<InstanceType<typeof ParamList> | null>(null);
const elParameterPane = ref<InstanceType<typeof ParameterPane> | null>(null);

onMounted(() => {
	sceneLightNodes.set('conditions', elConditions.value);
	sceneLightNodes.set('events', elEvents.value);
	sceneLightNodes.set('scripts', elScripts.value);
	sceneLightNodes.set('parameterPane', elParameterPane.value);
	const editor = Inspector.sceneLight;
	if (!editor) return;
	try {
		elConditions.value?.bind(new ConditionListInterface(editor, Scene));
		elEvents.value?.bind(new EventListInterface(editor, Scene));
		elScripts.value?.bind(
			new ScriptListInterface(editor as { target?: { id: string } }, Scene)
		);
		elParameterPane.value?.bind(elScripts.value);
		[
			sceneLightNodes.pickHandle('conditions'),
			sceneLightNodes.pickHandle('events'),
			sceneLightNodes.pickHandle('scripts')
		].forEach((el) => {
			if (el) on(el, 'change', Scene.listChange);
		});
	} catch (e) {
		console.warn('[SceneLightPage] meta init skipped:', (e as Error)?.message);
	}
});
</script>
