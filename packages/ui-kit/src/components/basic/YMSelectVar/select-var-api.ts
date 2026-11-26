import { getElementApi, setElementApi } from '../../../utils/element-apis';
import { elementDataOf } from '../../../utils/element-data';
import { addClass, removeClass, hasClass } from '../../../utils/dom';
import type { CustomBoxApi } from '../../business/YMCustomBox/custom-box-api';

/** 变量框元素：能力在 api 上，`type` / `filter` / `isPluginInput` 仍按元素读写 */
type VarBoxElement = HTMLElement & Pick<CustomBoxApi, 'type' | 'filter' | 'isPluginInput'>;
import type { SelectBoxApi } from '../YMSelectBox/select-box-api';
import type { ControlPair } from '../../../utils/control-pair';
import { defVar } from '../YMNumberVar/number-var-api';

export interface SelectVarApiOptions {
	customBoxFactory?: () => ControlPair<CustomBoxApi>;
	selectBoxFactory?: () => ControlPair<SelectBoxApi>;
	modelValue?: unknown;
	disabled?: boolean;
}

export interface SelectVarApi {
	mode: string | null;
	selectBox: HTMLElement | null;
	varBox: VarBoxElement | null;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	switch(mode?: string): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	loadItems(...args: unknown[]): void;
	getFocus(mode?: unknown): void;
	clear(...args: unknown[]): void;
	keydown(event: KeyboardEvent): void;
	pointerdown(event: PointerEvent): void;
	on(...args: unknown[]): void;
}

export function attachSelectVarApi(
	el: HTMLElement,
	options: SelectVarApiOptions = {}
): SelectVarApi {
	const existing = getElementApi<SelectVarApi>(el);
	if (existing) return existing;
	const box = el;
	const api = {} as SelectVarApi;

	const data = elementDataOf<SelectVarApi>(box);
	data.mode = null;
	data.selectBox = options.selectBoxFactory?.()?.root ?? null;
	data.varBox = (options.customBoxFactory?.()?.root ?? null) as VarBoxElement | null;
	if (data.varBox) {
		data.varBox.type = 'variable';
		data.varBox.filter = 'all';
	}

	const readValue = function (): unknown {
		switch (data.mode) {
			case 'constant':
				return getElementApi<SelectBoxApi>(data.selectBox)?.read();
			case 'variable':
				return getElementApi<CustomBoxApi>(data.varBox)?.read();
		}
	};

	const writeValue = function (value: unknown): void {
		switch (typeof value) {
			case 'string':
				switchMode('constant');
				getElementApi<SelectBoxApi>(data.selectBox)?.write(value);
				getElementApi<CustomBoxApi>(data.varBox)?.write(defVar);
				break;
			case 'object':
				switchMode('variable');
				getElementApi<SelectBoxApi>(data.selectBox)?.writeDefault();
				getElementApi<CustomBoxApi>(data.varBox)?.write(value);
				break;
		}
	};

	const switchMode = function (mode?: string): void {
		const focus = !mode && !hasClass(box, 'disabled');
		if (mode === undefined) {
			switch (data.mode) {
				case 'constant':
					mode = 'variable';
					break;
				case 'variable':
					mode = 'constant';
					break;
			}
		}
		if (data.mode !== mode) {
			removeClass(box, data.mode as string);
			addClass(box, mode as string);
			data.mode = mode as string;
			switch (mode) {
				case 'constant':
					data.varBox?.remove();
					if (data.selectBox) {
						if (data.selectBox) box.appendChild(data.selectBox);
						if (focus) data.selectBox?.focus();
					}
					break;
				case 'variable':
					data.selectBox?.remove();
					if (data.varBox) box.appendChild(data.varBox);
					if (focus) {
						data.varBox?.focus();
					}
					break;
			}
		}
	};

	const enable = function (): void {
		if (removeClass(box, 'disabled')) {
			getElementApi<SelectBoxApi>(data.selectBox)?.enable();
			getElementApi<CustomBoxApi>(data.varBox)?.enable();
		}
	};

	const disable = function (): void {
		if (addClass(box, 'disabled')) {
			getElementApi<SelectBoxApi>(data.selectBox)?.disable();
			getElementApi<CustomBoxApi>(data.varBox)?.disable();
		}
	};

	const loadItems = function (items: unknown): void {
		getElementApi<SelectBoxApi>(data.selectBox)?.loadItems(items);
	};

	const getFocus = function (_mode: unknown): void {
		switch (data.mode) {
			case 'constant':
				data.selectBox?.focus();
			case 'variable':
				return data.varBox?.focus();
		}
	};

	const clear = function (): void {
		getElementApi<SelectBoxApi>(data.selectBox)?.clear();
	};

	const keydown = function (event: KeyboardEvent): void {
		switch (event.code) {
			case 'Slash':
				event.preventDefault();
				switchMode();
				break;
		}
	};

	const pointerdown = function (event: PointerEvent): void {
		switch (event.button) {
			case 0:
				if (!hasClass(box, 'disabled') && event.target === box) {
					event.preventDefault();
					switchMode();
				}
				break;
			case 2:
				if (!hasClass(box, 'disabled')) {
					event.preventDefault();
					switchMode();
				}
				break;
		}
	};

	const on = function (
		type: string,
		listener: (event: Event) => void,
		listenerOptions?: boolean | AddEventListenerOptions
	): void {
		box.addEventListener(type, listener as EventListener, listenerOptions);
	};

	Object.assign(api, {
		read: readValue,
		write: writeValue,
		switch: switchMode,
		enable,
		disable,
		loadItems,
		getFocus,
		clear,
		keydown,
		pointerdown,
		on
	});
	Object.defineProperties(api, {
		mode: {
			get: () => data.mode,
			set: (value: unknown) => {
				data.mode = value as never;
			}
		},
		selectBox: {
			get: () => data.selectBox,
			set: (value: unknown) => {
				data.selectBox = value as never;
			}
		},
		varBox: {
			get: () => data.varBox,
			set: (value: unknown) => {
				data.varBox = value as never;
			}
		}
	});
	setElementApi(box, api);
	box.addEventListener('keydown', keydown as EventListener);
	box.addEventListener('pointerdown', pointerdown as EventListener);

	if (options.modelValue !== undefined && options.modelValue !== null) {
		writeValue(options.modelValue);
	}
	if (options.disabled) {
		disable();
	}

	return api;
}

export function createSelectVarElement(options?: SelectVarApiOptions): ControlPair<SelectVarApi> {
	const el = document.createElement('div');
	el.className = 'select-var';
	return { root: el, api: attachSelectVarApi(el, options) };
}
