import { reactive } from 'vue';
import { getWindowStore } from '@app/stores/window';
import { presetGetterBridge } from '@app/composables/preset-getter-bridge';
import { getFocus } from '@app/utils/element-utils';
import { PresetObject } from '@app/composables/usePresetObjectWindow';

export interface PresetGetterForm {
	type: string;
	presetId: string;
	variable: { type: string; key: string };
}

interface PresetGetterTarget {
	// oxlint-disable-next-line no-explicit-any
	dataValue?: any;
	// oxlint-disable-next-line no-explicit-any
	read?: () => any;
	input: (getter: Record<string, unknown>) => void;
	isPluginInput?: boolean;
}

/** 窗口交过来的控件实例：能力在包装层（`loadItems` / `enableHiddenMode`），DOM 在 `root`。 */
export interface PresetGetterControl {
	loadItems?: (items: unknown[]) => unknown;
	enableHiddenMode?: () => { relate?: (entries: unknown) => unknown } | undefined;
	root?: HTMLElement | null;
}

/** 窗口在 onMounted 里按模板 ref 交过来的三个控件实例。 */
export interface PresetGetterElements {
	type: PresetGetterControl | null;
	presetId: PresetGetterControl | null;
	variable: PresetGetterControl | null;
}

const rootOf = (control: PresetGetterControl | null | undefined): HTMLElement | null =>
	control?.root ?? null;

interface PresetGetterWindow {
	form: PresetGetterForm;
	initialize: (fields?: PresetGetterElements) => void;
	open: (target: PresetGetterTarget) => void;
	confirm: () => void;
	onWindowClosed: () => void;
}

interface PresetAccessorConfig {
	domKey: string;
	presetCategory: string;
	items: { name: string; value: string }[];
}

function createPresetGetterWindow(config: PresetAccessorConfig): PresetGetterWindow {
	const { domKey, presetCategory, items } = config;
	const form = reactive<PresetGetterForm>({
		type: 'trigger',
		presetId: '',
		variable: { type: 'local', key: '' }
	});
	let callback: ((getter: Record<string, unknown>) => void) | null = null;
	/**
	 * 控件元素：由窗口在 onMounted 时按模板 ref 交过来。
	 * 之前是 `composableEls.get(\`${domKey}-type\`)` —— 即「按 id 去全局注册表找裸元素」，
	 * 元素契约收尾要拆的就是这条路径。
	 */
	let fields: PresetGetterElements = { type: null, presetId: null, variable: null };

	const initialize = (next?: PresetGetterElements): void => {
		if (next) fields = { ...fields, ...next };
		const typeEl = fields.type;
		if (!typeEl) return;
		typeEl.loadItems?.(items);
		typeEl.enableHiddenMode?.()?.relate?.([
			{ case: 'by-id', targets: [rootOf(fields.presetId)] },
			{ case: 'variable', targets: [rootOf(fields.variable)] }
		]);
	};

	const open = (target: PresetGetterTarget): void => {
		callback = (getter: Record<string, unknown>) => target.input(getter);
		getWindowStore().open(domKey);

		const data = (target.read?.() ?? {}) as Partial<PresetGetterForm>;
		const type = data.type ?? 'trigger';
		let presetId = PresetObject.getDefaultPresetId(presetCategory);
		let variable = { type: 'local', key: '' };
		switch (type) {
			case 'trigger':
			case 'latest':
				break;
			case 'by-id':
				presetId = data.presetId!;
				break;
			case 'variable':
				variable = data.variable!;
				break;
		}
		Object.assign(form, { type, presetId, variable });
		// 表单桥来自模块（窗口组件 onMounted 时登记），不再从窗口根元素的 DOM 属性上取
		presetGetterBridge(domKey)?.get()?.setForm?.(form);
		getFocus(rootOf(fields.type));
	};

	const confirm = (): void => {
		const data = presetGetterBridge(domKey)?.get()?.getForm?.() ?? form;
		let getter: Record<string, unknown> | undefined;
		switch (data.type) {
			case 'trigger':
			case 'latest':
				getter = { type: data.type };
				break;
			case 'by-id': {
				if (data.presetId === '') {
					getFocus(rootOf(fields.presetId));
					return;
				}
				getter = { type: data.type, presetId: data.presetId };
				break;
			}
			case 'variable': {
				if ((data.variable as { key: string }).key === '') {
					getFocus(rootOf(fields.variable));
					return;
				}
				getter = { type: data.type, variable: data.variable };
				break;
			}
		}
		callback?.(getter!);
		getWindowStore().close(domKey);
	};

	const onWindowClosed = (): void => {
		callback = null;
	};

	return { form, initialize, open, confirm, onWindowClosed };
}

let lightWindow: PresetGetterWindow | null = null;
let objectWindow: PresetGetterWindow | null = null;

export function useLightGetterWindow(): PresetGetterWindow {
	if (!lightWindow) {
		lightWindow = createPresetGetterWindow({
			domKey: 'lightGetter',
			presetCategory: 'light',
			items: [
				{ name: 'Event Trigger Light', value: 'trigger' },
				{ name: 'Latest Light', value: 'latest' },
				{ name: 'By Light ID', value: 'by-id' },
				{ name: 'Variable', value: 'variable' }
			]
		});
	}
	return lightWindow;
}

export function useObjectGetterWindow(): PresetGetterWindow {
	if (!objectWindow) {
		objectWindow = createPresetGetterWindow({
			domKey: 'objectGetter',
			presetCategory: 'any',
			items: [
				{ name: 'Event Trigger Object', value: 'trigger' },
				{ name: 'Latest Scene Object', value: 'latest' },
				{ name: 'By Object ID', value: 'by-id' },
				{ name: 'Variable', value: 'variable' }
			]
		});
	}
	return objectWindow;
}
