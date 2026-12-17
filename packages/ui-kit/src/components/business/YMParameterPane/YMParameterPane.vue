<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
	addClass,
	dispatchChangeEvent,
	dispatchUpdateEvent,
	hide,
	read,
	removeClass,
	show,
	write
} from '../../../utils/dom';
import { elementDataOf } from '../../../utils/element-data';
import { getElementApi } from '../../../utils/element-apis';
import type { NumberBoxApi } from '../../basic/YMNumberBox/number-box-api';
import type { NumberVarApi } from '../../basic/YMNumberVar/number-var-api';
import type { ControlPair } from '../../../utils/control-pair';
import { createParamPaneCore, type ParamDef } from './param-pane-core';
import { useEventListener } from '../../../composables/useEventListener';
import type { ManifestEntry } from './manifest-entry';
import { readPayload } from '../../../utils/payload-event';

const core = createParamPaneCore();

interface PaneControlFactory {
	/** 每个控件都返回 pair：元素只作 DOM，方法从 api 取 */
	checkBox(): ControlPair;
	colorBox(): ControlPair;
	keyboardBox(): ControlPair;
	customBox(): ControlPair;
	detailBox(): ControlPair;
	detailSummary(): ControlPair;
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

interface DetailWrap {
	tag: 'detail-box';
	box: DetailBoxElement;
	summary: HTMLElement | null;
	grid: HTMLElement;
	children: ParamWrap[];
}

type DetailBoxElement = HTMLElement & {
	meta?: ManifestEntry | null;
	data?: ScriptDef | null;
	wrap?: DetailWrap;
};

type ParamInput = HTMLElement & {
	parameters?: Record<string, unknown> | null;
	key?: string | null;
	branched?: boolean;
	inputEventEnabled?: boolean;
	enable?(): void;
	disable?(): void;
	clear?(): void;
	update?(): void;
	input?: HTMLElement & { value?: string };
	numBox?: { input: HTMLElement & { value?: string } };
};

interface ParamInputData {
	parameters?: Record<string, unknown> | null;
	key?: string | null;
}

const inputData = (el: unknown): ParamInputData => elementDataOf<ParamInputData>(el);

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

interface ParamWrap {
	tag: ParamWrapTag;
	label: HTMLElement;
	input: ParamInput;
}

interface RepeatableRowWrap {
	param: ParamDef;
	tag?: string;
	label: HTMLElement;
	input: ParamInput;
}

type RecycleWrap = DetailWrap | ParamWrap;

interface RepeatableGroupInput extends HTMLDivElement {
	setTooltip: () => void;
	parameters: Record<string, unknown> | null;
	key: string | null;
	// oxlint-disable-next-line no-explicit-any
	read: () => any[];
	write: (value: Array<Record<string, unknown>>) => void;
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

const paneState = {
	scriptList: null as ParamScriptListElement | null,
	headPad: null as HTMLElement | null,
	metas: [] as ManifestEntry[],
	wraps: [] as DetailWrap[],
	detailBoxes: [] as DetailWrap[],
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
	createDetailBox?: () => unknown;
	clear?: () => void;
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
	createDetailBox: typeof createDetailBox;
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
	recycle: typeof recycle;
	clear: typeof clear;
	on: typeof on;
	componentChange: typeof componentChange;
	applyAffix: typeof applyAffix;
	onResize?: () => void;
}

/** 控件能力对象（self）：状态与方法都在这里，元素只作 DOM。 */
type ParameterPaneSelf = PaneStateAccessors &
	ParameterPaneApi & {
		/** 根元素：editor 包装层与窗口节点表从这里取 host */
		root: HTMLElement | null;
	};

/** 根元素（DOM）；能力在 api 上，两者不再混成一个对象 */
let el: HTMLElement | null = null;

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
	// 面板内部只按元素用控件（append / 测量）；能力在 pair.api 上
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

interface ParamScriptListElement extends HTMLElement {
	/** 能力对象带宿主元素（`YMParamList` 拆分后宿主与状态不再同一个对象）。 */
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
	// 宿主元素与能力对象（句柄）都收：DOM 判定在宿主上做，状态从能力对象读。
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

const rewrite = (parameters: Record<string, unknown>, key: string): void => {
	const self = api;
	for (const wrap of self.wraps) {
		const script = wrap.box.data!;
		const map = script.parameters;
		if (map !== parameters) continue;
		for (const { input } of wrap.children) {
			if (inputData(input).key === key) {
				write(input, parameters[key]);
				const host = scriptListHostOf();
				if (host) dispatchChangeEvent(host);
				if (input.branched) {
					getPlugin()?.reconstruct(script);
					self.updateParamDisplay(wrap.box);
					self.onResize?.();
				}
				return;
			}
		}
	}
};

const update = (): void => {
	const self = api;
	self.clear();
	self.appendHeadPad();
	let changed = false;
	const scripts = self.getData();
	const manifest = getManifest();
	const map = manifest?.guidMap ?? {};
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
			const banner = document.createElement('div');
			addClass(banner, 'deprecated-banner');
			banner.textContent = core.deprecatedBannerText(meta.overview.deprecated);
			el!.appendChild(banner);
		}
		const { groupOrder, groupMap } = core.groupParameters(paramList);
		const createParamRow = (
			_box: HTMLElement,
			grid: HTMLElement,
			children: ParamWrap[],
			parameter: ParamDef
		) => {
			const inputWrap = self.createParamInput(parameter)!;
			const { label, input } = inputWrap;
			const data = inputData(input);
			const key = parameter.key;
			const name = langMap.get(parameter.alias) ?? key;
			const desc = langMap.get(parameter.desc);
			const tip = core.formatParamTip(name, desc);
			self.updateParamInput(inputWrap, parameters[key]);
			label.textContent = name;
			getSetTooltip()?.(input as HTMLElement, tip);
			data.parameters = parameters;
			data.key = key;
			grid.appendChild(label);
			if (parameter.prefix || parameter.suffix) {
				self.applyAffix(input, parameter);
			}
			grid.appendChild(input);
			enableInput(input);
			if (parameter.readonly) {
				disableInput(input);
			}
			if (parameter.validate) {
				const validateInput = () => {
					const data = inputData(input);
					const val = data.parameters?.[data.key!];
					const ok = core.isParamValueValid(parameter, val, getPlugin());
					if (ok) {
						removeClass(input as HTMLElement, 'validate-error');
					} else {
						addClass(input as HTMLElement, 'validate-error');
					}
				};
				const nativeInput = (input as HTMLElement & { input?: HTMLElement }).input || input;
				nativeInput.addEventListener('input', validateInput);
			}
			children.push(inputWrap);
		};
		for (const g of groupOrder) {
			const isMain = g === '';
			const detailWrap = self.createDetailBox();
			const { box, summary, grid, children } = detailWrap;
			box.meta = meta;
			box.data = script;
			self.wraps.push(detailWrap);
			if (summary?.classList.contains('detail-summary')) {
				if (isMain) {
					summary.textContent = getLocal('parameter.param');
				} else {
					summary.textContent = langMap.get(g) ?? g;
				}
			}
			for (const parameter of groupMap.get(g)!) {
				if (parameter.hidden) continue;
				createParamRow(box, grid, children, parameter);
			}
			self.updateParamDisplay(box);
			el!.appendChild(box);
		}
	}
	if (changed) {
		const host = scriptListHostOf();
		if (host) dispatchChangeEvent(host);
	}
	if (self.updateEventEnabled) {
		dispatchUpdateEvent(el!);
	}
	self.onResize?.();
	scriptChangeActive.value = true;
};

const enableInput = (el: ParamInput): void => {
	if (el && typeof el.enable === 'function') {
		el.enable();
		return;
	}
	// 工厂件的 enable 经旁表取
	const api = getElementApi<{ enable?(): void }>(el);
	if (typeof api?.enable === 'function') {
		api.enable();
	} else {
		el?.classList?.remove('disabled');
	}
};

const disableInput = (el: ParamInput): void => {
	if (el && typeof el.disable === 'function') {
		el.disable();
		return;
	}
	const api = getElementApi<{ disable?(): void }>(el);
	if (typeof api?.disable === 'function') {
		api.disable();
	} else {
		el?.classList?.add('disabled');
	}
};

const appendHeadPad = (): void => {
	const self = api;
	let { headPad } = self;
	if (headPad === null || !headPad.parentNode) {
		headPad = headPadRef.value ?? document.createElement('div');
		headPad.style.display = 'none';
		self.headPad = headPad;
	}
	el!.appendChild(headPad);
};

const createDetailBox = (): DetailWrap => {
	const self = api;
	const { detailBoxes } = self;
	let box: HTMLElement;
	if (detailBoxes.length !== 0) {
		box = detailBoxes.pop()!.box;
		while (box.firstChild) {
			box.removeChild(box.firstChild);
		}
	} else {
		box = createControl('detailBox')!;
	}
	const tag = 'detail-box';
	const summary = createControl('detailSummary');
	const grid = document.createElement('div');
	addClass(grid, 'detail-grid');
	const wrap: DetailWrap = { tag, box, summary, grid, children: [] };
	box.appendChild(summary!);
	box.appendChild(grid);
	(box as HTMLElement & { wrap?: DetailWrap }).wrap = wrap;
	return wrap;
};

const createParamInput = (parameter: ParamDef): ParamWrap | null | undefined => {
	const config = getTypeConfig(parameter.type);
	if (config) {
		return config.create(api, parameter);
	}
	return undefined;
};

const updateParamInput = (wrap: ParamWrap, value: unknown): void => {
	switch (wrap.tag) {
		case 'check-box':
		case 'text-box':
			if (read(wrap.input) !== value) write(wrap.input, value);
			break;
		case 'number-box':
			if (read(wrap.input) !== value) {
				write(wrap.input, value);
			} else {
				wrap.input.input!.value = (value as { toString(): string }).toString();
			}
			break;
		case 'number-var':
			if (read(wrap.input) !== value) {
				write(wrap.input, value);
			} else if (typeof value === 'number') {
				const numBox = getElementApi<NumberVarApi>(wrap.input)?.numBox;
				const input = numBox ? getElementApi<NumberBoxApi>(numBox)?.input : undefined;
				if (input) input.value = value.toString();
			}
			break;
		case 'keyboard-box':
		case 'color-box':
			if (read(wrap.input) !== value) write(wrap.input, value);
			break;
		case 'select-box':
		case 'custom-box':
			if (read(wrap.input) !== value) {
				write(wrap.input, value);
			} else {
				wrap.input.update!();
			}
			break;
		case 'repeatable-group':
			if (read(wrap.input) !== value) {
				write(wrap.input, value);
			}
			break;
	}
};

const updateParamDisplay = (detailBox: DetailBoxElement): void => {
	const { states } = detailBox.meta!.manager;
	const mParams = detailBox.meta!.parameters!;
	const paramMap: Record<string, ParamDef> = {};
	for (const p of mParams) paramMap[p.key] = p;
	const wraps = detailBox.wrap!.children;
	for (const wrap of wraps) {
		const key = inputData(wrap.input).key;
		switch (states[key!]) {
			case false:
				hide(wrap.label);
				hide(wrap.input);
				continue;
			default:
				show(wrap.label);
				show(wrap.input);
				continue;
		}
	}
	for (const wrap of wraps) {
		const data = inputData(wrap.input);
		const key = data.key;
		const param = paramMap[key!];
		const parameters = data.parameters;
		if (param?.validate && parameters) {
			const value = parameters[key!];
			const ok = !!getPlugin()?.checkValidate(param, value);
			if (ok) {
				removeClass(wrap.input, 'validate-error');
			} else {
				addClass(wrap.input, 'validate-error');
			}
		} else {
			removeClass(wrap.input, 'validate-error');
		}
	}
};

const createCheckBox = (): ParamWrap => {
	const self = api;
	const { checkBoxes } = self;
	if (checkBoxes.length !== 0) {
		return checkBoxes.pop()!;
	}
	const tag = 'check-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('checkBox');
	if (input) {
		(input as ParamInput).inputEventEnabled = true;
		addClass(input, 'standard');
		addClass(input, 'large');
	}
	return { tag, label, input: input as ParamInput };
};

const createNumberBox = (): ParamWrap => {
	const self = api;
	const { numberBoxes } = self;
	if (numberBoxes.length !== 0) {
		return numberBoxes.pop()!;
	}
	const tag = 'number-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('numberBox');
	return { tag, label, input: input as ParamInput };
};

const createNumberVar = (): ParamWrap => {
	const self = api;
	const { numberVars } = self;
	if (numberVars.length !== 0) {
		return numberVars.pop()!;
	}
	const tag = 'number-var';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('numberVar');
	return { tag, label, input: input as ParamInput };
};

const createTextBox = (): ParamWrap => {
	const self = api;
	const { textBoxes } = self;
	if (textBoxes.length !== 0) {
		return textBoxes.pop()!;
	}
	const tag = 'text-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('textBox');
	const selection = getSelection();
	if (input) {
		if (selection?.inputKeydown) {
			input.addEventListener('keydown', selection.inputKeydown);
		}
		if (selection?.inputKeyup) {
			input.addEventListener('keyup', selection.inputKeyup);
		}
		if (selection?.inputPointerdown) {
			input.addEventListener('pointerdown', selection.inputPointerdown);
		}
		if (selection?.inputPointerup) {
			input.addEventListener('pointerup', selection.inputPointerup);
		}
	}
	return { tag, label, input: input as ParamInput };
};

const createSelectBox = (): ParamWrap => {
	const self = api;
	const { selectBoxes } = self;
	if (selectBoxes.length !== 0) {
		return selectBoxes.pop()!;
	}
	const tag = 'select-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('selectBox');
	return { tag, label, input: input as ParamInput };
};

const createKeyboardBox = (): ParamWrap => {
	const self = api;
	const { keyboardBoxes } = self;
	if (keyboardBoxes.length !== 0) {
		return keyboardBoxes.pop()!;
	}
	const tag = 'keyboard-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('keyboardBox');
	return { tag, label, input: input as ParamInput };
};

const createColorBox = (): ParamWrap => {
	const self = api;
	const { colorBoxes } = self;
	if (colorBoxes.length !== 0) {
		return colorBoxes.pop()!;
	}
	const tag = 'color-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('colorBox');
	return { tag, label, input: input as ParamInput };
};

const createCustomBox = (): ParamWrap => {
	const self = api;
	const { customBoxes } = self;
	if (customBoxes.length !== 0) {
		return customBoxes.pop()!;
	}
	const tag = 'custom-box';
	const label = document.createElement('div');
	addClass(label, 'text');
	const input = createControl('customBox');
	return { tag, label, input: input as ParamInput };
};

const createRepeatableGroup = (parameter: ParamDef): ParamWrap => {
	const template = parameter.repeatableGroup!.parameters;
	const tag = 'repeatable-group';
	const label = document.createElement('div');
	addClass(label, 'text');
	const container = document.createElement('div');
	container.className = 'repeatable-group';
	const rowsEl = document.createElement('div');
	rowsEl.className = 'repeatable-group-rows';
	const addBtn = document.createElement('button');
	addBtn.textContent = '+';
	addBtn.className = 'add-row-btn';
	container.appendChild(rowsEl);
	container.appendChild(addBtn);
	const input = container as RepeatableGroupInput;
	input.setTooltip = () => {};
	const data = inputData(input);
	data.parameters = null;
	data.key = null;
	const pane = api;
	input.read = function () {
		const result: Array<Record<string, unknown>> = [];
		for (const rowEl of rowsEl.children) {
			const data: Record<string, unknown> = {};
			for (const { param, input } of (rowEl as HTMLElement & { wraps: RepeatableRowWrap[] })
				.wraps) {
				data[param.key] = read(input);
			}
			result.push(data);
		}
		return result;
	};
	input.write = function (value: Array<Record<string, unknown>>) {
		rowsEl.innerHTML = '';
		const arr = core.normalizeRepeatableRows(value, template);
		for (const item of arr) {
			const row = document.createElement('div');
			row.className = 'repeatable-group-row';
			const removeBtn = document.createElement('button');
			removeBtn.className = 'repeatable-group-remove';
			removeBtn.textContent = '×';
			removeBtn.onclick = function (e: MouseEvent) {
				e.stopPropagation();
				row.remove();
				container.dispatchEvent(new Event('change', { bubbles: true }));
			};
			row.appendChild(removeBtn);
			const grid = document.createElement('div');
			addClass(grid, 'detail-grid');
			row.appendChild(grid);
			(row as HTMLElement & { wraps?: RepeatableRowWrap[] }).wraps = template.map(
				(subParam: ParamDef): RepeatableRowWrap => {
					const config = getTypeConfig(subParam.type);
					const wrap = config ? config.create(pane, subParam) : null;
					const val = core.resolveSubParamValue(item, subParam);
					if (wrap) {
						wrap.label.textContent = '';
						const data = inputData(wrap.input);
						data.parameters = item;
						data.key = subParam.key;
						write(wrap.input, val);
						enableInput(wrap.input);
						removeClass(wrap.input, 'validate-error');
						if (subParam.readonly) {
							disableInput(wrap.input);
						}
						grid.appendChild(wrap.label);
						if (subParam.prefix || subParam.suffix) {
							pane.applyAffix(wrap.input, subParam);
						}
						grid.appendChild(wrap.input);
					}
					return { param: subParam, ...wrap } as RepeatableRowWrap;
				}
			);
			rowsEl.appendChild(row);
		}
	};
	addBtn.onclick = function (e: MouseEvent) {
		e.stopPropagation();
		const data = input.read();
		data.push(core.createRepeatableRowData(template));
		input.write(data);
		container.dispatchEvent(new Event('change', { bubbles: true }));
	};
	return { tag, label, input: container as ParamInput };
};

const recycle = (wrap: RecycleWrap): void => {
	const self = api;
	switch (wrap.tag) {
		case 'detail-box': {
			const { children } = wrap;
			let i = children.length;
			while (--i >= 0) {
				self.recycle(children[i]);
			}
			children.length = 0;
			wrap.box.meta = null;
			wrap.box.data = null;
			self.detailBoxes.push(wrap);
			break;
		}
		case 'check-box':
		case 'number-box':
		case 'number-var':
		case 'text-box':
		case 'keyboard-box':
		case 'repeatable-group':
			wrap.label.remove();
			wrap.input.remove();
			inputData(wrap.input).parameters = null;
			inputData(wrap.input).key = null;
			if (wrap.tag === 'check-box') self.checkBoxes.push(wrap);
			if (wrap.tag === 'number-box') self.numberBoxes.push(wrap);
			if (wrap.tag === 'number-var') self.numberVars.push(wrap);
			if (wrap.tag === 'text-box') self.textBoxes.push(wrap);
			if (wrap.tag === 'keyboard-box') self.keyboardBoxes.push(wrap);
			break;
		case 'select-box':
			wrap.label.remove();
			wrap.input.remove();
			inputData(wrap.input).parameters = null;
			inputData(wrap.input).key = null;
			getElementApi<{ clear?: () => void }>(wrap.input)?.clear?.();
			self.selectBoxes.push(wrap);
			break;
		case 'color-box':
			wrap.label.remove();
			wrap.input.remove();
			inputData(wrap.input).parameters = null;
			inputData(wrap.input).key = null;
			if (wrap.input.tabIndex === 0) {
				self.colorBoxes.push(wrap);
			}
			break;
		case 'custom-box':
			wrap.label.remove();
			wrap.input.remove();
			inputData(wrap.input).parameters = null;
			inputData(wrap.input).key = null;
			if (wrap.input.tabIndex === 0) {
				self.customBoxes.push(wrap);
			}
			break;
	}
};

const clear = (): void => {
	const self = api;
	self.metas = [];
	const { wraps } = self;
	let i = wraps.length;
	if (i !== 0) {
		while (--i >= 0) {
			self.recycle(wraps[i]);
		}
		wraps.length = 0;
		el!.textContent = '';
	}
	if (!self.scriptList?.data) {
		scriptChangeActive.value = false;
	}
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

const componentChange = (event: Event): void => {
	const self = api;
	let element = event.target as HTMLElement;
	if (element.tagName === 'INPUT') {
		element = element.parentNode as HTMLElement;
	}
	if ((element.parentNode as HTMLElement | null)?.classList?.contains('number-var')) {
		element = element.parentNode as HTMLElement;
	}
	const { parameters, key } = elementDataOf<{
		parameters: Record<string, unknown>;
		key: string;
	}>(element);
	const { scriptList } = self;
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
				list: self,
				parameters: parameters,
				key: key,
				value: parameters[key]
			});
		}
	}
	parameters[key] = read(element);
	if (host) dispatchChangeEvent(host, 1);
	const grid = element.parentNode as HTMLElement;
	const detail = grid.parentNode as DetailBoxElement | null;
	if (detail?.meta) {
		if ((element as HTMLElement & { branched?: boolean }).branched) {
			getPlugin()?.reconstruct(detail.data!);
		}
		self.updateParamDisplay(detail);
		self.onResize?.();
	}
};

const applyAffix = (input: HTMLElement, param: ParamDef): void => {
	const font = 'var(--ym-font-mono)';
	if (param.prefix) {
		const pre = document.createElement('div');
		pre.textContent = param.prefix;
		addClass(pre, 'param-affix');
		addClass(pre, 'left');
		addClass(pre, 'text');
		input.insertBefore(pre, (input as HTMLElement & { input: HTMLElement }).input);
	}
	if (param.suffix) {
		const suf = document.createElement('div');
		suf.textContent = param.suffix;
		addClass(suf, 'param-affix');
		addClass(suf, 'right');
		addClass(suf, 'text');
		input.insertBefore(suf, (input as HTMLElement & { input: HTMLElement }).input);
	}
	if ((input as HTMLElement & { input: HTMLElement }).input) {
		if (param.prefix) {
			const pw = getMeasureText(param.prefix, font).width + 8;
			(input as HTMLElement & { input: HTMLElement }).input.style.paddingLeft = pw + 'px';
		}
		if (param.suffix) {
			const sw = getMeasureText(param.suffix, font).width + 8;
			(input as HTMLElement & { input: HTMLElement }).input.style.paddingRight = sw + 'px';
		}
	}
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

/**
 * 根元素上的 `update`（内层控件冒泡上来的自定义事件）：原样转发。
 */
const onSelfUpdate = (event: Event): void => {
	emit('update', event);
};

onMounted(() => {
	const host = root.value;
	if (!host) return;
	el = host;
	// 暴露对象补上根元素：editor 包装层与窗口节点表都从这里取 host（defineExpose 捕获的是引用）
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
		if (options.createDetailBox) {
			api.createDetailBox = options.createDetailBox as typeof api.createDetailBox;
		}
		if (options.clear) api.clear = options.clear as typeof api.clear;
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
		createDetailBox,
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
		recycle,
		clear,
		on,
		componentChange,
		applyAffix
	};
	Object.assign(api, paneApi);
	// 元素上不再挂方法：外部宿主经 defineExpose(api) / configure 使用
});

defineExpose(api);
</script>

<template>
	<div
		class="parameter-pane"
		ref="root"
		:id="props.id"
		@change="componentChange"
		@update="onSelfUpdate"
	>
		<slot />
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
