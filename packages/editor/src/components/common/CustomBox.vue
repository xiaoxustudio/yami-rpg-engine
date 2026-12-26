?
<template>
	<YMCustomBox
		ref="ym"
		:id="props.id"
		:type="props.type"
		:filter="props.filter"
		:disabled="props.disabled"
		:model-value="props.modelValue"
		:getters="getters"
		:parsers="parsers"
		:file-dialog="fileDialog"
		:browser="browser"
		:localize="localize"
		@write="onWrite"
		@input="onInput"
	/>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { YMCustomBox, setElementCapabilities } from '@open-yami/ui-kit';
import { customBoxOptions } from '../custom-box-opts';
import { useEventListener } from '@app/composables/useEventListener';
import { useRelatedVisibility } from '@app/composables/useRelatedVisibility';

interface Props {
	id?: string;
	type?: string;
	filter?: string;
	disabled?: boolean;
	isPluginInput?: boolean;
	modelValue?: unknown;
}

const props = withDefaults(defineProps<Props>(), {
	type: '',
	filter: '',
	disabled: false,
	isPluginInput: false,
	modelValue: null as never
});

const emit = defineEmits<{
	write: [value: unknown];
	input: [value: unknown];
	'update:modelValue': [value: unknown];
}>();

const onWrite = (value: unknown) => {
	emit('write', value);
	emit('update:modelValue', value);
};
const onInput = (value: unknown) => {
	emit('input', value);
	emit('update:modelValue', value);
};

const getters = (customBoxOptions.getters ?? null) as Record<
	string,
	(el: HTMLElement) => void
> | null;
const parsers = customBoxOptions.parsers ?? null;
const fileDialog = customBoxOptions.fileDialog ?? null;
const browser = customBoxOptions.browser ?? null;
const localize = customBoxOptions.localize ?? null;

const ym = ref<{
	root: HTMLElement | null;
	read(): unknown;
	write(value: unknown): void;
	input(value: unknown): void;
	enable(): void;
	disable(): void;
	focus(): void;
	update?(): void;
	on(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
} | null>(null);

const root = computed<HTMLElement | null>(() => ym.value?.root ?? null);
const setRelatedVisible = useRelatedVisibility(root);

const read = (): unknown => ym.value?.read();
const write = (value: unknown): void => ym.value?.write(value);
const input = (value: unknown): void => ym.value?.input(value);
const enable = (): void => ym.value?.enable();
const disable = (): void => ym.value?.disable();
const focus = (): void => ym.value?.focus();
const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => ym.value?.on(type, listener, options);

/**
 * 切换候选项过滤。
 *
 * 写的是根元素上的 `filter` **属性值**（普通自有属性），不是 Vue prop：`custom-box-opts` 的
 * getter（`VariableGetter.open(el)` 一类）在打开选择框时读的就是 `el.filter` 这个成员。
 * 旧契约正是靠 `registryElement(id).filter = x` 直接赋值；迁到组件实例后必须把这个写口显式
 * expose，否则「换操作数类型 → 变量框可选项过滤」会静默 no-op。
 */
const setFilter = (value: string): void => {
	const el = root.value as (HTMLElement & { filter?: string }) | null;
	if (el) el.filter = value;
};

/** 读回根元素上的 `filter` 自有属性（与 `setFilter` 配对，供表单与测试读）。 */
const getFilter = (): string =>
	(root.value as (HTMLElement & { filter?: string }) | null)?.filter ?? '';

/**
 * 把 `filter` prop 落到根元素的自有属性上。
 *
 * `YMCustomBox` 只写 `filter` **attribute**，而选择器与访问器读的是 `el.filter` **成员**
 * （`selector.open(el)` 的 `t.filter`）。静态 `filter="animation"` 不同步过来的话，
 * 文件选择器拿不到过滤条件，会列出全部资源。
 */
const applyFilter = (): void => {
	setFilter(props.filter);
};

const applyPluginInput = (): void => {
	const el = root.value as (HTMLElement & { isPluginInput?: boolean }) | null;
	if (el) el.isPluginInput = props.isPluginInput;
};

watch(() => props.filter, applyFilter, { flush: 'post' });
watch(() => props.isPluginInput, applyPluginInput, { flush: 'post' });

defineExpose({
	read,
	write,
	input,
	enable,
	disable,
	focus,
	on,
	setFilter,
	getFilter,
	setRelatedVisible,
	root
});

/**
 * `localize` 全局事件。
 */
const onLocalize = (): void => {
	ym.value?.update?.();
};

useEventListener(window, 'localize', onLocalize);

onMounted(() => {
	const el = root.value as HTMLElement & {
		read(): unknown;
		write(value: unknown): void;
		input(value: unknown): void;
		enable(): void;
		disable(): void;
		on(
			type: string,
			listener: (event: Event) => void,
			options?: boolean | AddEventListenerOptions
		): void;
	};
	if (!el) return;
	setElementCapabilities(el, { enable, disable });
	applyFilter();
	applyPluginInput();
	ym.value?.write(props.modelValue ?? '');
});
</script>
