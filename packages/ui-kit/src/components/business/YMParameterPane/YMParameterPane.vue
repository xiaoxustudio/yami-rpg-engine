<script setup lang="ts">
import { nextTick, onMounted, ref, shallowRef } from 'vue';
import {
	addClass,
	dispatchChangeEvent,
	dispatchUpdateEvent,
	read,
	removeClass,
	write
} from '../../../utils/dom';
import { getElementApi } from '../../../utils/element-apis';
import type { NumberBoxApi } from '../../basic/YMNumberBox/number-box-api';
import type { NumberVarApi } from '../../basic/YMNumberVar/number-var-api';
import type { ControlPair } from '../../../utils/control-pair';
import YMDetailBox from '../../basic/YMDetailBox/YMDetailBox.vue';
import YMDetailSummary from '../../basic/YMDetailSummary/YMDetailSummary.vue';
import { createParamPaneCore, type ParamDef } from './param-pane-core';
import { useEventListener } from '../../../composables/useEventListener';
import type { ManifestEntry } from './manifest-entry';
import { readPayload } from '../../../utils/payload-event';

const core = createParamPaneCore();

interface PaneControlFactory {
	checkBox(): ControlPair;
	colorBox(): ControlPair;
	keyboardBox(): ControlPair;
	customBox(): ControlPair;
	numberBox(): ControlPair;
	numberVar(): ControlPair;
	selectBox(): ControlPair;
	textBox(): ControlPair;
}

interface ScriptDef {
	id: string;
	parameters: Record<string, unknown>;
	[k: string]: unknown;
}

interface TypeRegistryConfig {
	create(pane: ParameterPaneSelf, parameter: ParamDef): ParamWrap | null;
}

interface SelectionAdapter {
	inputKeydown?: (event: KeyboardEvent) => void;
	inputKeyup?: (event: KeyboardEvent) => void;
	inputPointerdown?: (event: PointerEvent) => void;
	inputPointerup?: (event: PointerEvent) => void;
}

interface PluginAdapter {
	reconstruct(script: ScriptDef): boolean;
	checkValidate(param: ParamDef, val: unknown): boolean;
}

interface SelectListAdapter {
	target: HTMLElement | null;
	close(): void;
}

type ParamWrapTag =
	| 'check-box'
	| 'number-box'
	| 'number-var'
	| 'text-box'
	| 'keyboard-box'
	| 'select-box'
	| 'color-box'
	| 'custom-box'
	| 'repeatable-group';

type ParamInput = HTMLElement & {
	branched?: boolean;
	inputEventEnabled?: boolean;
	read(): unknown;
	write(value: unknown): void;
	enable?(): void;
	disable?(): void;
	input?: HTMLElement & { value?: string };
};

interface ParamWrap {
	tag: ParamWrapTag;
	label?: HTMLElement;
	input?: ParamInput | null;
	repeatable?: { template: ParamDef[] };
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
	tag: ParamWrapTag;
	wrap: ParamWrap;
	input: ParamInput | null;
	visible: boolean;
	parameters: Record<string, unknown>;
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

interface RowBinding {
	row: ViewRow;
	parameters: Record<string, unknown>;
	key: string;
	detail?: DetailModel;
	repeatableRow?: ViewRow;
}

interface Props {
	id?: string;
	controls?: PaneControlFactory | null;
	typeRegistry?: { get(type: string): TypeRegistryConfig | undefined } | null;
	// oxlint-disable-next-line no-explicit-any
	dataManifest?: (() => { guidMap: Record<string, ManifestEntry> } | null) | null;
	plugin?: PluginAdapter | null;
	localize?: ((key: string) => string) | null;
	selection?: SelectionAdapter | null;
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
	selection: null,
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
const rowBindings = new WeakMap<HTMLElement, RowBinding>();

const paneState = {
	scriptList: null as ParamScriptListElement | null,
	headPad: null as HTMLElement | null,
	metas: [] as ManifestEntry[],
	wraps: [] as DetailModel[],
	detailBoxes: [] as DetailModel[],
	checkBoxes: [] as ParamWrap[],
	numberBoxes: [] as ParamWrap[],
	numberVars: [] as ParamWrap[],
	textBoxes: [] as ParamWrap[],
	selectBoxes: [] as ParamWrap[],
	keyboardBoxes: [] as ParamWrap[],
	colorBoxes: [] as ParamWrap[],
	customBoxes: [] as ParamWrap[],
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
	createParamInput: typeof createParamInput;
	updateParamInput: typeof updateParamInput;
	updateParamDisplay: typeof updateParamDisplay;
	createCheckBox: typeof createCheckBox;
	createNumberBox: typeof createNumberBox;
	createNumberVar: typeof createNumberVar;
	createTextBox: typeof createTextBox;
	createSelectBox: typeof createSelectBox;
	createKeyboardBox: typeof createKeyboardBox;
	createColorBox: typeof createColorBox;
	createCustomBox: typeof createCustomBox;
	createRepeatableGroup: typeof createRepeatableGroup;
	clear: typeof clear;
	on: typeof on;
	componentChange: typeof componentChange;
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

const createControl = (kind: keyof PaneControlFactory): HTMLElement | null => {
	const factory = props.controls as PaneControlFactory | null;
	if (!factory) return null;
	return factory[kind]?.()?.root ?? null;
};

const getTypeConfig = (type: string): TypeRegistryConfig | undefined =>
	props.typeRegistry?.get(type);

const getManifest = (): { guidMap: Record<string, ManifestEntry> } | null =>
	props.dataManifest ? props.dataManifest() : null;

const getPlugin = (): PluginAdapter | null => props.plugin;

const getLocal = (key: string): string => (props.localize ? props.localize(key) : key);

const getSelection = (): SelectionAdapter | null => props.selection;

const getMeasureText = (text: string, font: string): { width: number } =>
	props.measureText ? props.measureText(text, font) : { width: 0 };

const getSetTooltip = (): ((el: HTMLElement, tip: string) => void) | null => props.setTooltip;

const getCustomTarget = (): HTMLElement | null => customDetailTarget?.() ?? null;

interface ParamScriptListElement extends HTMLElement {
	root?: HTMLElement | null;
	object?: { update: (...args: unknown[]) => unknown };
	data?: ScriptDef[];
	history: {
		editor: { target: unknown; meta: unknown } | null;
		save(data: Record<string, unknown>): void;
	};
}

interface ParamScriptListHandle {
	root?: HTMLElement | null;
	object?: { update: (...args: unknown[]) => unknown };
	data?: ScriptDef[];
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
	const host = scriptList.root ?? (scriptList as unknown as HTMLElement);
	if (!(host instanceof Element)) return;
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
			const item = read(host) as ScriptDef | null;
			return item ? [item] : [];
		};
	}
};

const writeRowValue = (row: ViewRow, value: unknown): void => {
	if (row.repeatable) {
		row.repeatable = createRepeatableModel(row, value);
		renderVersion.value += 1;
		return;
	}
	if (!row.input) return;
	if (read(row.input) !== value) write(row.input, value);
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
			if ((row.input as { branched?: boolean } | null)?.branched) {
				getPlugin()?.reconstruct(detail.script);
				self.updateParamDisplay(detail);
				self.onResize?.();
			}
			return;
		}
	}
};

const createWrap = (tag: ParamWrapTag, kind: keyof PaneControlFactory): ParamWrap => ({
	tag,
	input: createControl(kind) as ParamInput | null
});

const createCheckBox = (): ParamWrap => {
	const wrap = createWrap('check-box', 'checkBox');
	if (wrap.input) {
		wrap.input.inputEventEnabled = true;
		addClass(wrap.input, 'standard');
		addClass(wrap.input, 'large');
	}
	return wrap;
};

const createNumberBox = (): ParamWrap => createWrap('number-box', 'numberBox');

const createNumberVar = (): ParamWrap => createWrap('number-var', 'numberVar');

const createTextBox = (): ParamWrap => {
	const wrap = createWrap('text-box', 'textBox');
	const selection = getSelection();
	const input = wrap.input;
	if (input) {
		if (selection?.inputKeydown) input.addEventListener('keydown', selection.inputKeydown);
		if (selection?.inputKeyup) input.addEventListener('keyup', selection.inputKeyup);
		if (selection?.inputPointerdown) {
			input.addEventListener('pointerdown', selection.inputPointerdown);
		}
		if (selection?.inputPointerup)
			input.addEventListener('pointerup', selection.inputPointerup);
	}
	return wrap;
};

const createSelectBox = (): ParamWrap => createWrap('select-box', 'selectBox');

const createKeyboardBox = (): ParamWrap => createWrap('keyboard-box', 'keyboardBox');

const createColorBox = (): ParamWrap => createWrap('color-box', 'colorBox');

const createCustomBox = (): ParamWrap => createWrap('custom-box', 'customBox');

const createRepeatableGroup = (parameter?: ParamDef): ParamWrap => ({
	tag: 'repeatable-group',
	input: null,
	repeatable: { template: parameter?.repeatableGroup?.parameters ?? [] }
});

const createParamInput = (parameter: ParamDef): ParamWrap | null | undefined => {
	const config = getTypeConfig(parameter.type);
	if (config) {
		return config.create(api, parameter);
	}
	return undefined;
};

const updateParamInput = (wrap: ParamWrap, value: unknown): void => {
	const input = wrap.input;
	if (!input) return;
	switch (wrap.tag) {
		case 'check-box':
		case 'text-box':
			if (read(input) !== value) write(input, value);
			break;
		case 'number-box':
			if (read(input) !== value) {
				write(input, value);
			} else {
				input.input!.value = (value as { toString(): string }).toString();
			}
			break;
		case 'number-var':
			if (read(input) !== value) {
				write(input, value);
			} else if (typeof value === 'number') {
				const numBox = getElementApi<NumberVarApi>(input)?.numBox;
				const numberInput = numBox ? getElementApi<NumberBoxApi>(numBox)?.input : undefined;
				if (numberInput) numberInput.value = value.toString();
			}
			break;
		case 'keyboard-box':
		case 'color-box':
			if (read(input) !== value) write(input, value);
			break;
		case 'select-box':
		case 'custom-box':
			if (read(input) !== value) {
				write(input, value);
			} else {
				getElementApi<{ update?: () => void }>(input)?.update?.();
			}
			break;
		case 'repeatable-group':
			break;
	}
};

const enableInput = (input: ParamInput | null): void => {
	if (!input) return;
	if (typeof input.enable === 'function') {
		input.enable();
		return;
	}
	const control = getElementApi<{ enable?(): void }>(input);
	if (typeof control?.enable === 'function') {
		control.enable();
	} else {
		input.classList?.remove('disabled');
	}
};

const disableInput = (input: ParamInput | null): void => {
	if (!input) return;
	if (typeof input.disable === 'function') {
		input.disable();
		return;
	}
	const control = getElementApi<{ disable?(): void }>(input);
	if (typeof control?.disable === 'function') {
		control.disable();
	} else {
		input.classList?.add('disabled');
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

const validateRow = (row: ViewRow): void => {
	if (!row.input || !row.parameter.validate) return;
	const ok = core.isParamValueValid(row.parameter, row.parameters[row.key], getPlugin());
	if (ok) {
		removeClass(row.input, 'validate-error');
	} else {
		addClass(row.input, 'validate-error');
	}
};

const attachValidation = (row: ViewRow): void => {
	if (!row.input || !row.parameter.validate) return;
	const input = row.input;
	const nativeInput = input.input || input;
	nativeInput.addEventListener('input', () => validateRow(row));
};

const updateParamDisplay = (detail: DetailModel): void => {
	const meta = detail.meta;
	const states = meta?.manager?.states ?? {};
	const paramMap: Record<string, ParamDef> = {};
	for (const p of meta?.parameters ?? []) paramMap[p.key] = p;
	for (const row of detail.rows) {
		row.visible = states[row.key] !== false;
		const param = paramMap[row.key] ?? row.parameter;
		if (!row.input) continue;
		if (param?.validate) {
			const ok = core.isParamValueValid(param, row.parameters[row.key], getPlugin());
			if (ok) {
				removeClass(row.input, 'validate-error');
			} else {
				addClass(row.input, 'validate-error');
			}
		} else {
			removeClass(row.input, 'validate-error');
		}
	}
	renderVersion.value += 1;
};

const mountControl = (row: ViewRow, host: unknown): void => {
	if (!(host instanceof HTMLElement) || !row.input) return;
	if (row.input.parentElement !== host) {
		host.appendChild(row.input);
	}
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
	const wrap = api.createParamInput(parameter);
	if (!wrap) return null;
	const row: ViewRow = {
		id: ++rowSeq,
		key: parameter.key,
		label,
		parameter,
		tag: wrap.tag,
		wrap,
		input: null,
		visible: true,
		parameters
	};
	if (wrap.tag === 'repeatable-group' || parameter.type === 'repeatable-group') {
		row.repeatable = createRepeatableModel(row, value);
		return row;
	}
	const input = wrap.input;
	if (!input) return null;
	row.input = input;
	updateParamInput(wrap, value);
	enableInput(input);
	if (parameter.readonly) {
		disableInput(input);
	}
	if (parameter.prefix || parameter.suffix) {
		applyAffix(input, parameter);
	}
	rowBindings.set(input, {
		row,
		parameters,
		key: parameter.key,
		detail,
		repeatableRow
	});
	if (detail) {
		attachValidation(row);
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
	const tip = core.formatParamTip(name, desc);
	const row = createViewRow(parameter, parameters[key], parameters, name, detail);
	if (row?.input) {
		getSetTooltip()?.(row.input, tip);
	}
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

const findBinding = (target: EventTarget | null): RowBinding | null => {
	let element = target instanceof Element ? target : null;
	while (element) {
		const binding = rowBindings.get(element as HTMLElement);
		if (binding) return binding;
		element = element.parentElement;
	}
	return null;
};

const componentChange = (event: Event): void => {
	const binding = findBinding(event.target);
	if (!binding) return;
	const { row, detail, parameters, key, repeatableRow } = binding;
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
				parameters: parameters,
				key: key,
				value: parameters[key]
			});
		}
	}
	const value = row.input ? read(row.input) : parameters[key];
	parameters[key] = value;
	if (repeatableRow) {
		syncRepeatable(repeatableRow);
	}
	if (host) dispatchChangeEvent(host, 1);
	if (detail) {
		if ((row.input as { branched?: boolean } | null)?.branched) {
			getPlugin()?.reconstruct(detail.script);
		}
		api.updateParamDisplay(detail);
		api.onResize?.();
	}
};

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
		createParamInput,
		updateParamInput,
		updateParamDisplay,
		createCheckBox,
		createNumberBox,
		createNumberVar,
		createTextBox,
		createSelectBox,
		createKeyboardBox,
		createColorBox,
		createCustomBox,
		createRepeatableGroup,
		clear,
		on,
		componentChange,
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
		@change="componentChange"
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
											<div
												class="param-control-host"
												:style="{ display: 'contents' }"
												:ref="(el) => mountControl(subRow, el)"
											/>
										</template>
									</div>
								</div>
							</div>
							<button class="add-row-btn" @click="addRepeatableRow(row)">+</button>
						</div>
						<div
							v-else
							class="param-control-host"
							:style="{ display: 'contents' }"
							v-show="row.visible"
							:ref="(el) => mountControl(row, el)"
						/>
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
											<div
												class="param-control-host"
												:style="{ display: 'contents' }"
												:ref="(el) => mountControl(subRow, el)"
											/>
										</template>
									</div>
								</div>
							</div>
							<button class="add-row-btn" @click="addRepeatableRow(row)">+</button>
						</div>
						<div
							v-else
							class="param-control-host"
							:style="{ display: 'contents' }"
							v-show="row.visible"
							:ref="(el) => mountControl(row, el)"
						/>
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
