<template>
	<WindowFrame id="objectGetter" @confirm="onConfirm" @closed="objectGetter.onWindowClosed">
		<template #title
			><TitleBar
				>{{ t('components.objectGetter.title') }}
				<div class="close"></div></TitleBar
		></template>

		<div class="grid-box">
			<div class="text">{{ t('components.objectGetter-type.label') }}</div>
			<SelectBox
				:label="t('components.objectGetter-type.label')"
				id="objectGetter-type"
				ref="typeBox"
				v-tip="t('components.objectGetter-type.tip')"
				v-model="form.type"
			/>
			<div class="text">{{ t('components.objectGetter-presetId.label') }}</div>
			<CustomBox
				id="objectGetter-presetId"
				ref="presetIdBox"
				v-tip="t('components.objectGetter-presetId.tip')"
				type="preset-object"
				filter="any"
				v-model="form.presetId"
			/>
			<div class="text">{{ t('components.objectGetter-variable.label') }}</div>
			<CustomBox
				id="objectGetter-variable"
				ref="variableBox"
				v-tip="t('components.objectGetter-variable.tip')"
				type="variable"
				filter="object"
				v-model="form.variable"
			/>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ObjectGetter } from '@app/commands/accessors/preset-accessor-factory.ts';
import { useObjectGetterWindow } from '@app/composables/usePresetGetterWindow';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import CustomBox from '@app/components/common/CustomBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';

const { t } = useI18n();

const objectGetter = useObjectGetterWindow();
const form = objectGetter.form;

// 控件用模板 ref（组件 defineExpose），不再注册进 ElementRegistry。
const typeBox = ref<InstanceType<typeof SelectBox> | null>(null);
const presetIdBox = ref<InstanceType<typeof CustomBox> | null>(null);
const variableBox = ref<InstanceType<typeof CustomBox> | null>(null);

const onConfirm = () => {
	ObjectGetter?.confirm?.();
};

onMounted(() => {
	// 控件元素按模板 ref 交给 composable：它不再按 id 去注册表取裸元素
	objectGetter.initialize?.({
		type: typeBox.value,
		presetId: presetIdBox.value,
		variable: variableBox.value
	});
});
</script>

<style>
#objectGetter {
	width: 324px;
	height: 122px;
}

#objectGetter-confirm {
	right: 108px;
	bottom: 10px;
}

#objectGetter-cancel {
	right: 10px;
	bottom: 10px;
}
</style>
