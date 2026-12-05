<template>
	<WindowFrame id="lightGetter" @confirm="onConfirm" @closed="lightGetter.onWindowClosed">
		<template #title
			><TitleBar
				>{{ t('components.lightGetter.title') }}
				<div class="close"></div></TitleBar
		></template>

		<div class="grid-box">
			<div class="text">{{ t('components.lightGetter-type.label') }}</div>
			<SelectBox
				:label="t('components.lightGetter-type.label')"
				id="lightGetter-type"
				ref="typeBox"
				v-tip="t('components.lightGetter-type.tip')"
				v-model="form.type"
			/>
			<div class="text">{{ t('components.lightGetter-presetId.label') }}</div>
			<CustomBox
				id="lightGetter-presetId"
				ref="presetIdBox"
				v-tip="t('components.lightGetter-presetId.tip')"
				type="preset-object"
				filter="light"
				v-model="form.presetId"
			/>
			<div class="text">{{ t('components.lightGetter-variable.label') }}</div>
			<CustomBox
				id="lightGetter-variable"
				ref="variableBox"
				v-tip="t('components.lightGetter-variable.tip')"
				type="variable"
				filter="object"
				v-model="form.variable"
			/>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { LightGetter } from '@app/commands/accessors/preset-accessor-factory.ts';
import {
	useLightGetterWindow,
	type PresetGetterForm
} from '@app/composables/usePresetGetterWindow';
import { getFormFields, setFormFields } from '@app/composables/form-fields';
import { createFormBridge } from '@app/composables/form-bridge';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import CustomBox from '@app/components/common/CustomBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';

const { t } = useI18n();

const lightGetter = useLightGetterWindow();
const form = lightGetter.form;

// 控件用模板 ref（组件 defineExpose），不再注册进 ElementRegistry。
const typeBox = ref<InstanceType<typeof SelectBox> | null>(null);
const presetIdBox = ref<InstanceType<typeof CustomBox> | null>(null);
const variableBox = ref<InstanceType<typeof CustomBox> | null>(null);

const FIELD_BY_ID: Record<string, keyof PresetGetterForm> = {
	'lightGetter-type': 'type',
	'lightGetter-presetId': 'presetId',
	'lightGetter-variable': 'variable'
};

const controlOf = (id: string) => {
	if (id === 'lightGetter-type') return typeBox.value;
	if (id === 'lightGetter-presetId') return presetIdBox.value;
	if (id === 'lightGetter-variable') return variableBox.value;
	return null;
};

const setForm = (data: Partial<PresetGetterForm>): void =>
	setFormFields(form, data, FIELD_BY_ID, controlOf);
const getForm = (): PresetGetterForm => getFormFields(form, FIELD_BY_ID, controlOf);
const bridgeApi = { setForm, getForm };
const bridge = createFormBridge<typeof bridgeApi>('lightGetter');

const onConfirm = () => {
	LightGetter?.confirm?.();
};

onMounted(() => {
	// 控件元素按模板 ref 交给 composable：它不再按 id 去注册表取裸元素
	lightGetter.initialize?.({
		type: typeBox.value,
		presetId: presetIdBox.value,
		variable: variableBox.value
	});
	bridge.provide(bridgeApi);
});

onUnmounted(() => bridge.reset(bridgeApi));
</script>

<style>
#lightGetter {
	width: 324px;
	height: 122px;
}

#lightGetter-confirm {
	right: 108px;
	bottom: 10px;
}

#lightGetter-cancel {
	right: 10px;
	bottom: 10px;
}
</style>
