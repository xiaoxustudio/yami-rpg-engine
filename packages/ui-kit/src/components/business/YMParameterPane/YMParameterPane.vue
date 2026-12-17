<script setup lang="ts">
import { nextTick, onMounted, ref, shallowRef, type Component } from 'vue';
import { addClass, dispatchChangeEvent, dispatchUpdateEvent, read } from '../../../utils/dom';
import YMDetailBox from '../../basic/YMDetailBox/YMDetailBox.vue';
import YMDetailSummary from '../../basic/YMDetailSummary/YMDetailSummary.vue';
import { createParamPaneCore, type ParamDef } from './param-pane-core';
import { useEventListener } from '../../../composables/useEventListener';
import type { ManifestEntry } from './manifest-entry';
import type { ParamControlSpec, ParamControlTag } from '../type-registry';
import { readPayload } from '../../../utils/payload-event';

const core = createParamPaneCore();

interface PaneControlComponents {
	checkBox: Component;
	colorBox: Component;
	keyboardBox: Component;
	customBox: Component;
	numberBox: Component;
	numberVar: Component;
	selectBox: Component;
	textBox: Component;
}

interface ScriptDef {
	id: string;
	parameters: Record<string, unknown>;
	[k: string]: unknown;
}

interface TypeRegistryConfig {
	create(pane: unknown, parameter: unknown): ParamControlSpec | null;
}

interface PluginAdapter {
	reconstruct(script: ScriptDef): boolean;
	checkValidate(param: ParamDef, val: unknown): boolean;
}

interface SelectListAdapter {
	target: HTMLElement | null;
	close(): void;
}

interface ControlInstance {
	root?: HTMLElement | null;
	input?: HTMLElement | null;
	inputEl?: HTMLElement | null;
	read?(): unknown;
	write?(value: unknown): void;
	enable?(): void;
	disable?(): void;
	getFocus?(mode?: string): unknown;
	on?(
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void;
}

interface RepeatableItem {
	id: number;
	item: Record<string, unknown>;
	rows: ViewRow[];
}

interface RepeatableModel {
	template: ParamDef[];
	rows: RepeatableItem[];
}

interface ViewRow {
	id: number;
	key: string;
	label: string;
	parameter: ParamDef;
	tag: ParamControlTag;
	spec: ParamControlSpec;
	value: unknown;
	visible: boolean;
	invalid: boolean;
	disabled: boolean;
	branched: boolean;
	parameters: Record<string, unknown>;
	detail?: DetailModel;
	repeatableRow?: ViewRow;
	tip: string;
	control: ControlInstance | null;
	suppressWrite: boolean;
	refFn: (el: unknown) => void;
	repeatable?: RepeatableModel;
}

interface DetailModel {
	id: number;
	meta: ManifestEntry;
	script: ScriptDef;
	summary: string;
	rows: ViewRow[];
	customTarget: HTMLElement | null;
}

type ViewBlock =
	| { id: number; kind: 'banner'; text: string }
	| { id: number; kind: 'detail'; detail: DetailModel };

const controlKeys: Record<ParamControlTag, keyof PaneControlComponents | null> = {
	'check-box': 'checkBox',
	'color-box': 'colorBox',
	'keyboard-box': 'keyboardBox',
	'custom-box': 'customBox',
	'number-box': 'numberBox',
	'number-var': 'numberVar',
	'select-box': 'selectBox',
	'text-box': 'textBox',
	'repeatable-group': null
};

interface Props {
	id?: string;
	controls?: PaneControlComponents | null;
	typeRegistry?: { get(type: string): TypeRegistryConfig | undefined } | null;
	// oxlint-disable-next-line no-explicit-any
	dataManifest?: (() => { guidMap: Record<string, ManifestEntry> } | null) | null;
	plugin?: PluginAdapter | null;
	localize?: ((key: string) => string) | null;
	selectList?: SelectListAdapter | null;
	measureText?: ((text: string, font: string) => { width: number }) | null;
	setTooltip?: ((el: HTMLElement, tip: string) => void) | null;
}

const props = withDefaults(defineProps<Props>(), {
	controls: null,
	typeRegistry: null,
	dataManifest: null,
	plugin: null,
	localize: null,
	selectList: null,
	measureText: null,
	setTooltip: null
});

const emit = defineEmits<{
	update: [event: Event];
}>();

const root = ref<HTMLElement | null>(null);
const headPadRef = ref<HTMLElement | null>(null);
const viewBlocks = shallowRef<ViewBlock[]>([]);
const renderVersion = ref(0);

const paneState = {
	scriptList: null as ParamScriptListElement | null,
	headPad: null as HTMLElement | null,
	metas: [] as ManifestEntry[],
	wraps: [] as DetailModel[],
	detailBoxes: [] as DetailModel[],
	checkBoxes: [] as unknown[],
	numberBoxes: [] as unknown[],
	numberVars: [] as unknown[],
	textBoxes: [] as unknown[],
	selectBoxes: [] as unknown[],
	keyboardBoxes: [] as unknown[],
	colorBoxes: [] as unknown[],
	customBoxes: [] as unknown[],
	updateEventEnabled: false
};

const paneStateFields = [
	'scriptList',
	'headPad',
	'metas',
	'wraps',
	'detailBoxes',
	'checkBoxes',
	'numberBoxes',
	'numberVars',
	'textBoxes',
	'selectBoxes',
	'keyboardBoxes',
	'colorBoxes',
	'customBoxes',
	'updateEventEnabled'
] as const;

type PaneStateAccessors = { [K in keyof typeof paneState]: (typeof paneState)[K] };

export interface ParameterPaneConfigureOptions {
	getData?: () => ScriptDef[];
	onResize?: () => void;
	detailTarget?: () => HTMLElement | null;
}

interface ParameterPaneApi {
	configure(options: ParameterPaneConfigureOptions): void;
	getData: () => ScriptDef[];
	windowLocalize: typeof windowLocalize;
	scriptChange: typeof scriptChange;
	bind: typeof bind;
	rewrite: typeof rewrite;
	update: typeof update;
	appendHeadPad: typeof appendHeadPad;
	updateParamDisplay: typeof updateParamDisplay;
	clear: typeof clear;
	on: typeof on;
	applyAffix: typeof applyAffix;
	getCustomTarget: () => HTMLElement | null;
	onResize?: () => void;
}

type ParameterPaneSelf = PaneStateAccessors &
	ParameterPaneApi & {
		root: HTMLElement | null;
	};

let el: HTMLElement | null = null;
let rowSeq = 0;
let customDetailTarget: (() => HTMLElement | null) | null = null;

const api = { root: null } as ParameterPaneSelf;

const scriptChangeActive = ref(false);

const attachStateAccessors = (self: ParameterPaneSelf): void => {
	for (const key of paneStateFields) {
		Object.defineProperty(self, key, {
			configurable: true,
			get: () => paneState[key],
			set: (value: unknown) => {
				paneState[key] = value as never;
			}
		});
	}
};

const controlComponent = (tag: ParamControlTag): Component | null => {
	const key = controlKeys[tag];
	if (!key) return null;
	return props.controls?.[key] ?? null;
};

const controlProps = (row: ViewRow): Record<string, unknown> => ({
	...row.spec.props,
	modelValue: row.value
});

const getTypeConfig = (type: string): TypeRegistryConfig | undefined =>
	props.typeRegistry?.get(type);

const getManifest = (): { guidMap: Record<string, ManifestEntry> } | null =>
	props.dataManifest ? props.dataManifest() : null;

const getPlugin = (): PluginAdapter | null => {
	const plugin = props.plugin;
	if (
		!plugin ||
		typeof plugin.reconstruct !== 'function' ||
		typeof plugin.checkValidate !== 'function'
	) {
		return null;
	}
	return plugin;
};

const getLocal = (key: string): string => (props.localize ? props.localize(key) : key);

const getMeasureText = (text: string, font: string): { width: number } =>
	props.measureText ? props.measureText(text, font) : { width: 0 };

const getSetTooltip = (): ((el: HTMLElement, tip: string) => void) | null => props.setTooltip;

const getCustomTarget = (): HTMLElement | null => customDetailTarget?.() ?? null;

interface ParamScriptListElement extends HTMLElement {
	root?: HTMLElement | null;
	element?: HTMLElement;
	object?: { update: (...args: unknown[]) => unknown };
	data?: ScriptDef[];
	history: {
		editor: { target: unknown; meta: unknown } | null;
		save(data: Record<string, unknown>): void;
	};
}

interface ParamScriptListHandle {
	root?: HTMLElement | null;
	element?: HTMLElement;
	object?: { update: (...args: unknown[]) => unknown };
	data?: ScriptDef[];
	read?(): unknown;
}

const scriptListHostOf = (): Element | null => {
	const { scriptList } = api;
	if (!scriptList) return null;
	if (scriptList.root instanceof Element) return scriptList.root;
	return scriptList instanceof Element ? scriptList : null;
};

const bind = (scriptList: ParamScriptListHandle): void => {
	const self = api;
	self.scriptList = scriptList as unknown as ParamScriptListElement;
	const host =
		scriptList instanceof Element
			? scriptList
			: scriptList.element instanceof Element
				? scriptList.element
				: scriptList.root instanceof Element
					? scriptList.root
					: null;
	if (!host) return;
	if (host.classList.contains('param-list')) {
		const object = scriptList.object!;
		const { update } = object;
		self.getData = () => scriptList.data!;
		object.update = (...args: unknown[]) => {
			update.apply(object, args);
			self.update();
		};
	}
	if (host.classList.contains('tree-list')) {
		self.getData = () => {
			const item =
				typeof scriptList.read === 'function'
					? scriptList.read()
					: read(scriptList as unknown as HTMLElement);
			return (item as ScriptDef | null) ? [item as ScriptDef] : [];
		};
	}
};

const writeControlValue = (row: ViewRow, value: unknown): void => {
	row.value = value;
	const control = row.control;
	if (!control || typeof control.write !== 'function') return;
	row.suppressWrite = true;
	try {
		control.write(value);
	} finally {
		row.suppressWrite = false;
	}
};

const writeRowValue = (row: ViewRow, value: unknown): void => {
	if (row.repeatable) {
		row.repeatable = createRepeatableModel(row, value);
		renderVersion.value += 1;
		return;
	}
	writeControlValue(row, value);
};

const rewrite = (parameters: Record<string, unknown>, key: string): void => {
	const self = api;
	for (const detail of self.wraps) {
		if (detail.script.parameters !== parameters) continue;
		for (const row of detail.rows) {
			if (row.key !== key) continue;
			writeRowValue(row, parameters[key]);
			const host = scriptListHostOf();
			if (host) dispatchChangeEvent(host);
			if (row.branched) {
				getPlugin()?.reconstruct(detail.script);
				self.updateParamDisplay(detail);
				self.onResize?.();
			}
			return;
		}
	}
};

const applyAffix = (input: HTMLElement, param: ParamDef): void => {
	const font = 'var(--ym-font-mono)';
	const inner = (input as HTMLElement & { input?: HTMLElement }).input ?? null;
	if (param.prefix) {
		const pre = document.createElement('div');
		pre.textContent = param.prefix;
		addClass(pre, 'param-affix');
		addClass(pre, 'left');
		addClass(pre, 'text');
		input.insertBefore(pre, inner);
	}
	if (param.suffix) {
		const suf = document.createElement('div');
		suf.textContent = param.suffix;
		addClass(suf, 'param-affix');
		addClass(suf, 'right');
		addClass(suf, 'text');
		input.insertBefore(suf, inner);
	}
	if (inner) {
		if (param.prefix) {
			const pw = getMeasureText(param.prefix, font).width + 8;
			inner.style.paddingLeft = pw + 'px';
		}
		if (param.suffix) {
			const sw = getMeasureText(param.suffix, font).width + 8;
			inner.style.paddingRight = sw + 'px';
		}
	}
};

const applyAffixPadding = (row: ViewRow, rootEl: HTMLElement): void => {
	const param = row.parameter;
	if (!param.prefix && !param.suffix) return;
	const control = row.control;
	const inner = (control?.inputEl ??
		control?.input ??
		rootEl.querySelector('input')) as HTMLElement | null;
	if (!inner) return;
	const font = 'var(--ym-font-mono)';
	if (param.prefix) {
		inner.style.paddingLeft = getMeasureText(param.prefix, font).width + 8 + 'px';
	}
	if (param.suffix) {
		inner.style.paddingRight = getMeasureText(param.suffix, font).width + 8 + 'px';
	}
};

const bindControl = (row: ViewRow, control: unknown): void => {
	if (!control) {
		row.control = null;
		return;
	}
	if (row.control === control) return;
	row.control = control as ControlInstance;
	writeControlValue(row, row.value);
	if (row.disabled) row.control.disable?.();
	const rootEl = row.control.root instanceof HTMLElement ? row.control.root : null;
	if (!rootEl) return;
	if (row.tip) getSetTooltip()?.(rootEl, row.tip);
	applyAffixPadding(row, rootEl);
};

const validateRowValue = (row: ViewRow, value: unknown): void => {
	if (!row.parameter.validate) {
		if (row.invalid) {
			row.invalid = false;
			renderVersion.value += 1;
		}
		return;
	}
	const invalid = !core.isParamValueValid(row.parameter, value, getPlugin());
	if (row.invalid !== invalid) {
		row.invalid = invalid;
		renderVersion.value += 1;
	}
};

const updateParamDisplay = (detail: DetailModel): void => {
	const meta = detail.meta;
	const states = meta?.manager?.states ?? {};
	const paramMap: Record<string, ParamDef> = {};
	for (const p of meta?.parameters ?? []) paramMap[p.key] = p;
	for (const row of detail.rows) {
		row.visible = states[row.key] !== false;
		const param = paramMap[row.key] ?? row.parameter;
		if (param?.validate) {
			row.invalid = !core.isParamValueValid(param, row.parameters[row.key], getPlugin());
		} else {
			row.invalid = false;
		}
	}
	renderVersion.value += 1;
};

const createControlSpec = (parameter: ParamDef): ParamControlSpec | null => {
	if (parameter.type === 'repeatable-group') return { tag: 'repeatable-group' };
	const config = getTypeConfig(parameter.type);
	if (!config) return null;
	return config.create(api, parameter);
};

const createRepeatableItem = (topRow: ViewRow, item: Record<string, unknown>): RepeatableItem => {
	const model = topRow.repeatable!;
	const itemModel: RepeatableItem = { id: ++rowSeq, item, rows: [] };
	for (const subParam of model.template) {
		const subRow = createViewRow(
			subParam,
			core.resolveSubParamValue(item, subParam),
			item,
			'',
			undefined,
			topRow
		);
		if (subRow) itemModel.rows.push(subRow);
	}
	return itemModel;
};

const createRepeatableModel = (row: ViewRow, value: unknown): RepeatableModel => {
	const parameter = row.parameter;
	const template = parameter.repeatableGroup?.parameters ?? [];
	const model: RepeatableModel = { template, rows: [] };
	const arr = core.normalizeRepeatableRows(
		value as Array<Record<string, unknown>> | null | undefined,
		template
	);
	row.repeatable = model;
	for (const item of arr) {
		model.rows.push(createRepeatableItem(row, item));
	}
	return model;
};

const createViewRow = (
	parameter: ParamDef,
	value: unknown,
	parameters: Record<string, unknown>,
	label: string,
	detail: DetailModel | undefined,
	repeatableRow?: ViewRow
): ViewRow | null => {
	const spec = createControlSpec(parameter);
	if (!spec) return null;
	const row: ViewRow = {
		id: ++rowSeq,
		key: parameter.key,
		label,
		parameter,
		tag: spec.tag,
		spec,
		value,
		visible: true,
		invalid: false,
		disabled: Boolean(parameter.readonly),
		branched: Boolean((parameter as { wrap?: boolean }).wrap),
		parameters,
		detail,
		repeatableRow,
		tip: '',
		control: null,
		suppressWrite: false,
		refFn: () => {}
	};
	row.refFn = (control: unknown) => bindControl(row, control);
	if (spec.tag === 'repeatable-group') {
		row.repeatable = createRepeatableModel(row, value);
	}
	return row;
};

const createTopRow = (
	parameter: ParamDef,
	parameters: Record<string, unknown>,
	detail: DetailModel,
	langMap: { get(key: string | undefined): string | undefined }
): ViewRow | null => {
	const key = parameter.key;
	const name = langMap.get(parameter.alias) ?? key;
	const desc = langMap.get(parameter.desc);
	const row = createViewRow(parameter, parameters[key], parameters, name, detail);
	if (row) row.tip = core.formatParamTip(name, desc);
	return row;
};

const syncRepeatable = (row: ViewRow): void => {
	if (!row.repeatable) return;
	row.parameters[row.key] = row.repeatable.rows.map((item) => item.item);
};

const notifyHostChange = (): void => {
	const host = scriptListHostOf();
	if (host) dispatchChangeEvent(host, 1);
};

const addRepeatableRow = (row: ViewRow): void => {
	if (!row.repeatable) return;
	const item = core.createRepeatableRowData(row.repeatable.template);
	row.repeatable.rows.push(createRepeatableItem(row, item));
	syncRepeatable(row);
	renderVersion.value += 1;
	notifyHostChange();
};

const removeRepeatableRow = (row: ViewRow, item: RepeatableItem): void => {
	if (!row.repeatable) return;
	const index = row.repeatable.rows.indexOf(item);
	if (index !== -1) row.repeatable.rows.splice(index, 1);
	syncRepeatable(row);
	renderVersion.value += 1;
	notifyHostChange();
};

const update = (): void => {
	const self = api;
	self.clear();
	let changed = false;
	const scripts = self.getData();
	const manifest = getManifest();
	const map = manifest?.guidMap ?? {};
	const blocks: ViewBlock[] = [];
	const details: DetailModel[] = [];
	const customTarget = getCustomTarget();
	for (const script of scripts) {
		const meta = map[script.id];
		if (!meta) continue;
		self.metas.push(meta);
		if (getPlugin()?.reconstruct(script)) {
			changed = true;
		}
		const paramList = meta.parameters;
		if (!paramList?.length) continue;
		const langMap = meta.langMap.update();
		const parameters = script.parameters;
		if (meta.overview?.deprecated && paramList.length) {
			blocks.push({
				id: ++rowSeq,
				kind: 'banner',
				text: core.deprecatedBannerText(meta.overview.deprecated)
			});
		}
		const { groupOrder, groupMap } = core.groupParameters(paramList);
		for (const g of groupOrder) {
			const isMain = g === '';
			const summary = isMain ? getLocal('parameter.param') : (langMap.get(g) ?? g);
			const detail: DetailModel = {
				id: ++rowSeq,
				meta,
				script,
				summary,
				rows: [],
				customTarget
			};
			for (const parameter of groupMap.get(g)!) {
				if (parameter.hidden) continue;
				const row = createTopRow(parameter, parameters, detail, langMap);
				if (row) detail.rows.push(row);
			}
			updateParamDisplay(detail);
			details.push(detail);
			blocks.push({ id: detail.id, kind: 'detail', detail });
		}
	}
	viewBlocks.value = blocks;
	paneState.wraps = details;
	paneState.detailBoxes = details;
	renderVersion.value += 1;
	if (changed) {
		const host = scriptListHostOf();
		if (host) dispatchChangeEvent(host);
	}
	if (self.updateEventEnabled) {
		dispatchUpdateEvent(el!);
	}
	void nextTick(() => self.onResize?.());
	scriptChangeActive.value = true;
};

const clear = (): void => {
	const self = api;
	self.metas = [];
	paneState.wraps = [];
	paneState.detailBoxes = [];
	viewBlocks.value = [];
	renderVersion.value += 1;
	scriptChangeActive.value = false;
};

const on = (
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void => {
	el!.addEventListener(type, listener, options);
	if (type === 'update') {
		api.updateEventEnabled = true;
	}
};

const applyControlValue = (row: ViewRow, value: unknown): void => {
	const oldValue = row.parameters[row.key];
	const { scriptList } = api;
	const host = scriptListHostOf();
	if (scriptList && host?.classList.contains('param-list')) {
		const { history } = scriptList;
		const { editor } = history;
		if (editor) {
			history.save({
				type: 'script-parameter-change',
				editor: editor,
				target: editor.target,
				meta: editor.meta,
				list: api,
				parameters: row.parameters,
				key: row.key,
				value: oldValue
			});
		}
	}
	row.value = value;
	row.parameters[row.key] = value;
	if (row.repeatableRow) {
		syncRepeatable(row.repeatableRow);
	}
	if (host) dispatchChangeEvent(host, 1);
	if (row.detail) {
		if (row.branched) {
			getPlugin()?.reconstruct(row.detail.script);
		}
		api.updateParamDisplay(row.detail);
		api.onResize?.();
	}
};

const onControlEvent = (
	row: ViewRow,
	kind: 'update' | 'input' | 'change',
	value: unknown
): void => {
	if (row.suppressWrite) return;
	const commitKind =
		row.tag === 'keyboard-box'
			? 'input'
			: row.tag === 'check-box' || row.tag === 'number-box' || row.tag === 'text-box'
				? 'change'
				: 'update';
	if (kind === commitKind) {
		if (Object.is(row.value, value)) return;
		applyControlValue(row, value);
	} else if (row.tag === 'text-box' && kind === 'input') {
		validateRowValue(row, value);
	}
};

const onControlUpdate = (row: ViewRow, value: unknown): void =>
	onControlEvent(row, 'update', value);
const onControlInput = (row: ViewRow, value: unknown): void => onControlEvent(row, 'input', value);
const onControlChange = (row: ViewRow, value: unknown): void =>
	onControlEvent(row, 'change', value);

const appendHeadPad = (): void => {
	const pad = headPadRef.value;
	if (pad && el) el.appendChild(pad);
};

const windowLocalize = (_event: Event): void => {
	const self = api;
	for (const { langMap } of self.metas) {
		const oldMap = langMap.active;
		const newMap = langMap.update().active;
		if (oldMap !== newMap) {
			self.update();
			return;
		}
	}
};

const scriptChange = (event: Event): void => {
	const self = api;
	for (const meta of self.metas) {
		if (meta === readPayload<{ changedMeta?: unknown }>(event).changedMeta) {
			const selectList = props.selectList;
			if (selectList && el!.contains(selectList.target as HTMLElement)) {
				selectList.close();
			}
			self.update();
			return;
		}
	}
};

useEventListener(window, 'localize', windowLocalize);
useEventListener(window, 'script-change', scriptChange, { enabled: scriptChangeActive });

const onSelfUpdate = (event: Event): void => {
	emit('update', event);
};

onMounted(() => {
	const host = root.value;
	if (!host) return;
	el = host;
	api.root = host;
	attachStateAccessors(api);
	api.scriptList = null;
	api.headPad = headPadRef.value;
	api.metas = [];
	api.wraps = [];
	api.detailBoxes = [];
	api.checkBoxes = [];
	api.numberBoxes = [];
	api.numberVars = [];
	api.textBoxes = [];
	api.selectBoxes = [];
	api.keyboardBoxes = [];
	api.colorBoxes = [];
	api.customBoxes = [];
	api.updateEventEnabled = false;
	const configure = (options: ParameterPaneConfigureOptions): void => {
		if (options.getData) api.getData = options.getData;
		if (options.onResize) api.onResize = options.onResize;
		if (options.detailTarget) customDetailTarget = options.detailTarget;
	};
	const paneApi: ParameterPaneApi = {
		configure,
		getData: (): ScriptDef[] => [],
		windowLocalize,
		scriptChange,
		bind,
		rewrite,
		update,
		appendHeadPad,
		updateParamDisplay,
		clear,
		on,
		applyAffix,
		getCustomTarget
	};
	Object.assign(api, paneApi);
});

defineExpose(api);
</script>

<template>
	<div
		class="parameter-pane"
		ref="root"
		:id="props.id"
		:data-version="renderVersion"
		@update="onSelfUpdate"
	>
		<slot />
		<template v-for="block in viewBlocks" :key="block.id">
			<div v-if="block.kind === 'banner'" class="deprecated-banner">{{ block.text }}</div>
			<template v-else-if="block.detail.customTarget">
				<Teleport :to="block.detail.customTarget">
					<template v-for="row in block.detail.rows" :key="row.id">
						<div class="text" v-show="row.visible">{{ row.label }}</div>
						<div v-if="row.repeatable" class="repeatable-group" v-show="row.visible">
							<div class="repeatable-group-rows">
								<div
									v-for="repeatableItem in row.repeatable.rows"
									:key="repeatableItem.id"
									class="repeatable-group-row"
								>
									<button
										class="repeatable-group-remove"
										@click="removeRepeatableRow(row, repeatableItem)"
									>
										×
									</button>
									<div class="detail-grid">
										<template
											v-for="subRow in repeatableItem.rows"
											:key="subRow.id"
										>
											<div class="text">{{ subRow.label }}</div>
											<div class="param-control">
												<div
													v-if="subRow.parameter.prefix"
													class="param-affix left text"
												>
													{{ subRow.parameter.prefix }}
												</div>
												<div
													v-if="subRow.parameter.suffix"
													class="param-affix right text"
												>
													{{ subRow.parameter.suffix }}
												</div>
												<component
													:is="controlComponent(subRow.tag)"
													:ref="subRow.refFn"
													v-bind="controlProps(subRow)"
													:class="{ 'validate-error': subRow.invalid }"
													@update:modelValue="
														onControlUpdate(subRow, $event)
													"
													@input="onControlInput(subRow, $event)"
													@change="onControlChange(subRow, $event)"
												/>
											</div>
										</template>
									</div>
								</div>
							</div>
							<button class="add-row-btn" @click="addRepeatableRow(row)">+</button>
						</div>
						<div v-else class="param-control" v-show="row.visible">
							<div v-if="row.parameter.prefix" class="param-affix left text">
								{{ row.parameter.prefix }}
							</div>
							<div v-if="row.parameter.suffix" class="param-affix right text">
								{{ row.parameter.suffix }}
							</div>
							<component
								:is="controlComponent(row.tag)"
								:ref="row.refFn"
								v-bind="controlProps(row)"
								:class="{ 'validate-error': row.invalid }"
								@update:modelValue="onControlUpdate(row, $event)"
								@input="onControlInput(row, $event)"
								@change="onControlChange(row, $event)"
							/>
						</div>
					</template>
				</Teleport>
			</template>
			<YMDetailBox v-else open>
				<YMDetailSummary v-if="block.detail.summary">{{
					block.detail.summary
				}}</YMDetailSummary>
				<div class="detail-grid">
					<template v-for="row in block.detail.rows" :key="row.id">
						<div class="text" v-show="row.visible">{{ row.label }}</div>
						<div v-if="row.repeatable" class="repeatable-group" v-show="row.visible">
							<div class="repeatable-group-rows">
								<div
									v-for="repeatableItem in row.repeatable.rows"
									:key="repeatableItem.id"
									class="repeatable-group-row"
								>
									<button
										class="repeatable-group-remove"
										@click="removeRepeatableRow(row, repeatableItem)"
									>
										×
									</button>
									<div class="detail-grid">
										<template
											v-for="subRow in repeatableItem.rows"
											:key="subRow.id"
										>
											<div class="text">{{ subRow.label }}</div>
											<div class="param-control">
												<div
													v-if="subRow.parameter.prefix"
													class="param-affix left text"
												>
													{{ subRow.parameter.prefix }}
												</div>
												<div
													v-if="subRow.parameter.suffix"
													class="param-affix right text"
												>
													{{ subRow.parameter.suffix }}
												</div>
												<component
													:is="controlComponent(subRow.tag)"
													:ref="subRow.refFn"
													v-bind="controlProps(subRow)"
													:class="{ 'validate-error': subRow.invalid }"
													@update:modelValue="
														onControlUpdate(subRow, $event)
													"
													@input="onControlInput(subRow, $event)"
													@change="onControlChange(subRow, $event)"
												/>
											</div>
										</template>
									</div>
								</div>
							</div>
							<button class="add-row-btn" @click="addRepeatableRow(row)">+</button>
						</div>
						<div v-else class="param-control" v-show="row.visible">
							<div v-if="row.parameter.prefix" class="param-affix left text">
								{{ row.parameter.prefix }}
							</div>
							<div v-if="row.parameter.suffix" class="param-affix right text">
								{{ row.parameter.suffix }}
							</div>
							<component
								:is="controlComponent(row.tag)"
								:ref="row.refFn"
								v-bind="controlProps(row)"
								:class="{ 'validate-error': row.invalid }"
								@update:modelValue="onControlUpdate(row, $event)"
								@input="onControlInput(row, $event)"
								@change="onControlChange(row, $event)"
							/>
						</div>
					</template>
				</div>
			</YMDetailBox>
		</template>
		<div ref="headPadRef" style="display: none"></div>
	</div>
</template>

<style module lang="scss">
:global(:where(.parameter-pane)) {
	display: block;
	padding-bottom: 60px;
}

:global(:where(.repeatable-group)) {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
}

:global(:where(.repeatable-group-rows)) {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

:global(:where(.repeatable-group-row)) {
	display: flex;
	align-items: flex-start;
	gap: 4px;
	padding: 4px;
	border: 1px solid var(--border-color);
	border-radius: 2px;
}

:global(.repeatable-group-row .repeatable-group-remove) {
	position: relative;
	width: 20px;
	height: 20px;
	flex-shrink: 0;
}

:global(.repeatable-group .add-row-btn) {
	position: relative;
	width: auto;
	padding: 2px 12px;
	height: 22px;
}

:global(:where(.detail-grid)) {
	display: grid;
	margin: 4px 4px 4px 10px;
	grid-gap: 4px;
	grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
}

:global(:where(.detail-grid > .text)) {
	line-height: 20px;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

:global(:where(.param-control)) {
	position: relative;
	min-width: 0;
}

:global(:where(.param-affix)) {
	position: absolute;
	padding: 0 4px;
	line-height: 18px;
	font-family: var(--font-family-mono);
	color: var(--text-color-unit);
	pointer-events: none;
	user-select: none;
}

:global(:where(.param-affix.left)) {
	left: 0;
}

:global(:where(.param-affix.right)) {
	right: 0;
}

:global(:where(.deprecated-banner)) {
	padding: 6px 10px;
	margin: 4px 4px 0;
	font-size: 11px;
	color: var(--ym-color-warning);
	background: var(--ym-color-warning-bg);
	border: 1px solid var(--ym-color-warning-border);
	border-radius: 2px;
}

:global(:where(.validate-error)) {
	outline: 1px solid var(--text-color-error);
	outline-offset: -1px;
}

:global(:where(.repeatable-group-row .detail-grid)) {
	grid-template-columns: auto 1fr;
	margin: 0;
	flex: 1;
	min-width: 0;
}
</style>
