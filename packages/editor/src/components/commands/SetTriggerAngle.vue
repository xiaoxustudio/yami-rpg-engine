<template>
	<WindowFrame id="setTriggerAngle" @confirm="onConfirm">
		<template #title
			><TitleBar
				>{{ t('components.setTriggerAngle.title') }}
				<div class="close" /></TitleBar
		></template>

		<div class="grid-box">
			<div class="text">{{ t('components.setTriggerAngle-trigger.label') }}</div>
			<CustomBox
				id="setTriggerAngle-trigger"
				v-tip="t('components.setTriggerAngle-trigger.tip')"
				v-focus
				type="trigger"
				v-model="form.trigger"
			/>
			<div class="text">{{ t('components.setTriggerAngle-angle.label') }}</div>
			<CustomBox
				id="setTriggerAngle-angle"
				v-tip="t('components.setTriggerAngle-angle.tip')"
				type="angle"
				v-model="form.angle"
			/>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useSetTriggerAngleCommandSchema } from '@app/composables/commands/useSetTriggerAngleCommandSchema';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import CustomBox from '@app/components/common/CustomBox.vue';

const { t } = useI18n();

const { form, save } = useSetTriggerAngleCommandSchema();

const onConfirm = () => {
	save();
};
</script>

<style lang="scss">
@use 'abstracts' as ym;

#setTriggerAngle {
	width: 324px;
	height: 122px;
	@include ym.dialog-actions;
}
</style>
