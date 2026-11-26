import { getElementApi, setElementApi } from '../../../utils/element-apis';
import { elementDataOf } from '../../../utils/element-data';
import { addClass, removeClass, hasClass, dispatchChangeEvent } from '../../../utils/dom';
import type { CustomBoxApi } from '../../business/YMCustomBox/custom-box-api';

/** 变量框元素：能力在 api 上，`type` / `filter` / `isPluginInput` 仍按元素读写 */
type VarBoxElement = HTMLElement & Pick<CustomBoxApi, 'type' | 'filter' | 'isPluginInput'>;
import type { NumberBoxApi } from '../YMNumberBox/number-box-api';
import type { ControlPair } from '../../../utils/control-pair';

export interface NumberVarApiOptions {
	customBoxFactory?: () => ControlPair<CustomBoxApi>;
	numberBoxFactory?: (dom?: HTMLElement | null) => ControlPair<NumberBoxApi>;
	modelValue?: unknown;
	disabled?: boolean;
}

export interface NumberVarApi {
	mode: string | null;
	numBox: HTMLElement | null;
	varBox?: VarBoxElement | null;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	switch(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	getFocus(mode?: string): unknown;
	on(...args: unknown[]): void;
	keydown(event: KeyboardEvent): void;
	pointerdown(event: PointerEvent): void;
}

export const defVar = { type: 'local', key: 'key' };
export const defVarForPlugin = { getter: 'variable', type: 'local', key: 'key' };

export function attachNumberVarApi(
	el: HTMLElement,
	options: NumberVarApiOptions = {}
): NumberVarApi {
	const existing = getElementApi<NumberVarApi>(el);
	if (existing) return existing;
	const box = el;
	const api = {} as NumberVarApi;
	const data = elementDataOf<NumberVarApi>(box);

	let currentMode: string | null = null;

	const numBox: HTMLElement | null = options.numberBoxFactory?.(el)?.root ?? null;
	const varBox = (options.customBoxFactory?.()?.root ?? null) as VarBoxElement | null;
	if (varBox) {
		varBox.type = 'variable';
		varBox.filter = 'number';
	}

	data.mode = currentMode;
	data.numBox = numBox;
	data.varBox = varBox;

	const readValue = function (): unknown {
		switch (currentMode) {
			case 'constant':
				return getElementApi<NumberBoxApi>(numBox)?.read();
			case 'variable':
				return getElementApi<CustomBoxApi>(varBox)?.read();
		}
	};

	const writeValue = function (value: unknown): void {
		switch (typeof value) {
			case 'number':
				switchMode('constant');
				getElementApi<NumberBoxApi>(numBox)?.write(value);
				getElementApi<CustomBoxApi>(varBox)?.write(
					varBox?.isPluginInput ? defVarForPlugin : defVar
				);
				break;
			case 'string': {
				const n = Number(value);
				if (!isNaN(n)) {
					switchMode('constant');
					getElementApi<NumberBoxApi>(numBox)?.write(n);
					getElementApi<CustomBoxApi>(varBox)?.write(
						varBox?.isPluginInput ? defVarForPlugin : defVar
					);
				}
				break;
			}
			case 'object':
				switchMode('variable');
				getElementApi<NumberBoxApi>(numBox)?.write(0);
				getElementApi<CustomBoxApi>(varBox)?.write(value);
				break;
		}
	};

	const switchMode = function (target?: string): void {
		const focus = !target && !hasClass(box, 'disabled');
		if (target === undefined) {
			switch (currentMode) {
				case 'constant':
					target = 'variable';
					break;
				case 'variable':
					target = 'constant';
					break;
			}
		}
		if (currentMode !== target) {
			removeClass(box, currentMode as string);
			addClass(box, target as string);
			currentMode = target as string;
			data.mode = currentMode;
			switch (target) {
				case 'constant':
					varBox?.remove();
					if (numBox) if (numBox) box.appendChild(numBox);
					const numInput = getElementApi<NumberBoxApi>(numBox)?.input;
					if (focus && numInput) {
						numInput?.focus();
						numInput.select();
					}
					break;
				case 'variable':
					numBox?.remove();
					if (varBox) box.appendChild(varBox);
					if (focus) {
						varBox?.focus();
					}
					break;
			}
			dispatchChangeEvent(box);
		}
	};

	const enable = function (): void {
		if (removeClass(box, 'disabled')) {
			getElementApi<NumberBoxApi>(numBox)?.enable();
			getElementApi<CustomBoxApi>(varBox)?.enable();
		}
	};

	const disable = function (): void {
		if (addClass(box, 'disabled')) {
			getElementApi<NumberBoxApi>(numBox)?.disable();
			getElementApi<CustomBoxApi>(varBox)?.disable();
		}
	};

	const getFocus = function (mode?: string): unknown {
		switch (currentMode) {
			case 'constant':
				return getElementApi<NumberBoxApi>(numBox)?.getFocus(mode);
			case 'variable':
				return varBox?.focus();
		}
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
		getFocus,
		keydown,
		pointerdown,
		on
	});
	for (const key of ['mode', 'numBox', 'varBox'] as const) {
		Object.defineProperty(api, key, {
			configurable: true,
			get: () => data[key],
			set: (value: unknown) => {
				data[key] = value as never;
			}
		});
	}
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

export function createNumberVarElement(options?: NumberVarApiOptions): ControlPair<NumberVarApi> {
	const el = document.createElement('div');
	el.className = 'number-var';
	return { root: el, api: attachNumberVarApi(el, options) };
}
