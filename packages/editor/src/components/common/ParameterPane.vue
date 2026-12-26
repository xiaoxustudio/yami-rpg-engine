<template>
	<YMParameterPane
		ref="ym"
		:id="props.id"
		:class="{ hidden: !visible }"
		:controls="controls"
		:type-registry="TypeRegistry"
		:data-manifest="dataManifest"
		:plugin="plugin"
		:localize="localize"
		:select-list="selectList"
		:measure-text="measureText"
		:set-tooltip="setTooltip"
	>
		<slot />
	</YMParameterPane>
</template>

<script setup lang="ts">
import { computed, ref, toValue } from 'vue';
import { useI18n } from 'vue-i18n';
import { YMParameterPane } from '@open-yami/ui-kit';
import type { ManifestEntry } from '@open-yami/ui-kit';
import CheckBox from '@app/components/common/CheckBox.vue';
import ColorBox from '@app/components/common/ColorBox.vue';
import KeyboardBox from '@app/components/common/KeyboardBox.vue';
import CustomBox from '@app/components/common/CustomBox.vue';
import NumberBox from '@app/components/common/NumberBox.vue';
import NumberVar from '@app/components/common/NumberVar.vue';
import ParamListControl from '@app/components/common/ParamListControl.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import TextBox from '@app/components/common/TextBox.vue';
import { TypeRegistry } from '@app/components/type-registry';
import { Select } from '@app/components/select-list';
import { Data } from '@app/data/data-object';
import {
	checkValidateRuntimeParameter,
	reconstructRuntimeScript,
	runtimeMetaManifest
} from '@app/plugins/runtime-meta';
import { measureText as measureTextUtil } from '@app/utils/dom';
import { setTooltip as setTooltipUtil } from '@app/utils/element-utils';
import { controlApiOfElement } from '@app/utils/control-instance';

interface Props {
	id?: string;
}

const props = withDefaults(defineProps<Props>(), { id: '' });

const { t } = useI18n();

const controls = {
	checkBox: CheckBox,
	colorBox: ColorBox,
	keyboardBox: KeyboardBox,
	customBox: CustomBox,
	numberBox: NumberBox,
	numberVar: NumberVar,
	selectBox: SelectBox,
	textBox: TextBox,
	paramList: ParamListControl
};

const dataManifest = (): { guidMap: Record<string, ManifestEntry> } => {
	const runtime = runtimeMetaManifest();
	if (!Data.manifest) {
		return runtime as unknown as { guidMap: Record<string, ManifestEntry> };
	}
	return {
		guidMap: { ...Data.manifest.guidMap, ...runtime.guidMap }
	} as unknown as { guidMap: Record<string, ManifestEntry> };
};
const plugin = computed(
	() =>
		({
			reconstruct(script: Record<string, unknown>): boolean {
				return reconstructRuntimeScript(
					script as { id: string; parameters: Record<string, unknown> }
				);
			},
			checkValidate(param: unknown, val: unknown): boolean {
				return checkValidateRuntimeParameter(param as never, val);
			}
		}) as {
			reconstruct(script: Record<string, unknown>): boolean;
			checkValidate(param: unknown, val: unknown): boolean;
		}
);
const localize = (key: string): string => t(key);
const selectList = computed(() => Select);
const measureText = (text: string, font: string): { width: number } => measureTextUtil(text, font);
const setTooltip = (el: HTMLElement, tip: string): void => setTooltipUtil(el, tip);

const visible = ref(true);

const ym = ref<{
	root: HTMLElement | null;
	wraps?: unknown[];
	bind(scriptList: unknown): void;
	rewrite(parameters: Record<string, unknown>, key: string): void;
	update(): void;
	clear(): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
	configure(options: Record<string, unknown>): void;
} | null>(null);

const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const show = (): void => {
	visible.value = true;
};
const hide = (): void => {
	visible.value = false;
};
const hasParameters = (): boolean => (ym.value?.wraps?.length ?? 0) !== 0;

const bind = (scriptList: unknown): void => {
	// 页面交出的是控件实例或列表根元素：先换成包装层，再取它暴露的 YMParamList 实例；
	// 拆分后 object/data 只在实例上，元素只剩 DOM。
	const wrapper =
		scriptList instanceof Element
			? (controlApiOfElement(scriptList) as { self?: unknown } | null)
			: (scriptList as { self?: unknown } | null);
	const handle = toValue(wrapper?.self) ?? wrapper ?? scriptList;
	ym.value?.bind(handle as never);
};
const rewrite = (parameters: Record<string, unknown>, key: string): void =>
	ym.value?.rewrite(parameters, key);
const update = (): void => ym.value?.update();
const clear = (): void => ym.value?.clear();
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

const configure = (options: Record<string, unknown>): void => ym.value?.configure(options);

defineExpose({ bind, rewrite, update, clear, on, configure, root, show, hide, hasParameters });
</script>
