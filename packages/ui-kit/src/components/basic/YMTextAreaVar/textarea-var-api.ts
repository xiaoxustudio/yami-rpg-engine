import { getElementApi, setElementApi } from '../../../utils/element-apis';
import { elementDataOf } from '../../../utils/element-data';
import { addClass, removeClass, hasClass } from '../../../utils/dom';
import type { CustomBoxApi } from '../../business/YMCustomBox/custom-box-api';

/** 变量框元素：能力在 api 上，`type` / `filter` / `isPluginInput` 仍按元素读写 */
type VarBoxElement = HTMLElement & Pick<CustomBoxApi, 'type' | 'filter' | 'isPluginInput'>;
import type { TextAreaApi } from '../YMTextArea/text-area-api';
import type { ControlPair } from '../../../utils/control-pair';
import { defVar } from '../YMNumberVar/number-var-api';

export interface TextAreaVarApiOptions {
	customBoxFactory?: () => ControlPair<CustomBoxApi>;
	textAreaFactory?: () => ControlPair<TextAreaApi>;
	modelValue?: unknown;
	disabled?: boolean;
}

export interface TextAreaVarApi {
	mode: string | null;
	strBox?: HTMLElement | null;
	varBox?: VarBoxElement | null;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	switch(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	getFocus(mode?: string): unknown;
	keydown(event: KeyboardEvent): void;
	pointerdown(event: PointerEvent): void;
	on(...args: unknown[]): void;
}

export function attachTextAreaVarApi(
	el: HTMLElement,
	options: TextAreaVarApiOptions = {}
): TextAreaVarApi {
	const existing = getElementApi<TextAreaVarApi>(el);
	if (existing) return existing;
	const box = el;
	const api = {} as TextAreaVarApi;
	const data = elementDataOf<TextAreaVarApi>(box);

	let currentMode: string | null = null;

	const strBox: HTMLElement | null = options.textAreaFactory?.()?.root ?? null;
	const varBox = (options.customBoxFactory?.()?.root ?? null) as VarBoxElement | null;
	if (varBox) {
		varBox.type = 'variable';
		varBox.filter = 'string';
	}

	data.mode = currentMode;
	data.strBox = strBox;
	data.varBox = varBox;

	const readValue = function (): unknown {
		switch (currentMode) {
			case 'constant':
				return getElementApi<TextAreaApi>(strBox)?.read();
			case 'variable':
				return getElementApi<CustomBoxApi>(varBox)?.read();
		}
	};

	const writeValue = function (value: unknown): void {
		switch (typeof value) {
			case 'string':
				switchMode('constant');
				getElementApi<TextAreaApi>(strBox)?.write(value);
				getElementApi<CustomBoxApi>(varBox)?.write(defVar);
				break;
			case 'object':
				switchMode('variable');
				getElementApi<TextAreaApi>(strBox)?.write('');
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
					if (strBox) if (strBox) box.appendChild(strBox);
					const strInput = getElementApi<TextAreaApi>(strBox)?.input;
					if (focus && strInput) {
						strInput?.focus();
						strInput.select();
					}
					break;
				case 'variable':
					strBox?.remove();
					if (varBox) box.appendChild(varBox);
					if (focus) {
						varBox?.focus();
					}
					break;
			}
		}
	};

	const enable = function (): void {
		if (removeClass(box, 'disabled')) {
			getElementApi<TextAreaApi>(strBox)?.enable();
			getElementApi<CustomBoxApi>(varBox)?.enable();
		}
	};

	const disable = function (): void {
		if (addClass(box, 'disabled')) {
			getElementApi<TextAreaApi>(strBox)?.disable();
			getElementApi<CustomBoxApi>(varBox)?.disable();
		}
	};

	const getFocus = function (mode?: string): unknown {
		switch (currentMode) {
			case 'constant':
				return getElementApi<TextAreaApi>(strBox)?.getFocus(mode);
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
	Object.defineProperties(api, {
		mode: {
			get: () => data.mode,
			set: (value: unknown) => {
				data.mode = value as never;
			}
		},
		strBox: {
			get: () => data.strBox,
			set: (value: unknown) => {
				data.strBox = value as never;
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

export function createTextAreaVarElement(
	options?: TextAreaVarApiOptions
): ControlPair<TextAreaVarApi> {
	const el = document.createElement('div');
	el.className = 'textarea-var';
	return { root: el, api: attachTextAreaVarApi(el, options) };
}
