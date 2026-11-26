import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { addClass, removeClass, dispatchChangeEvent } from '../../../utils/dom';

export interface KeyboardBoxApiOptions {
	modelValue?: number;
	disabled?: boolean;
}

export interface KeyboardBoxApi {
	input?: HTMLInputElement;
	dataValue: number | null;
	inputEventEnabled: boolean;
	focusEventEnabled: boolean;
	blurEventEnabled: boolean;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	inputCode(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	getFocus(...args: unknown[]): void;
	on(...args: unknown[]): void;
}

const codeToKey = (code: string): string => {
	if (code.startsWith('Key')) return code.slice(3);
	if (code.startsWith('Digit')) return code.slice(5);
	if (code.startsWith('Numpad')) return code.slice(6);
	if (code.startsWith('Arrow')) return code.slice(5);
	return code;
};

const showChildNodes = (el: HTMLElement): void => {
	for (const child of Array.from(el.children)) {
		(child as HTMLElement).style.display = '';
	}
};

const hideChildNodes = (el: HTMLElement): void => {
	for (const child of Array.from(el.children)) {
		(child as HTMLElement).style.display = 'none';
	}
};

export function attachKeyboardBoxApi(
	el: HTMLElement,
	options: KeyboardBoxApiOptions = {}
): KeyboardBoxApi {
	const existing = getElementApi<KeyboardBoxApi>(el);
	if (existing) return existing;
	const box = el;
	const api = {} as KeyboardBoxApi;

	const input = document.createElement('input');
	addClass(input, 'keyboard-box-input');
	input.type = 'text';
	input.addEventListener('keydown', (event: KeyboardEvent) => {
		event.stopPropagation();
		event.preventDefault();
		switch (event.code) {
			case 'Backspace':
				inputCode(0);
				break;
			case 'Enter':
			case 'NumpadEnter':
				event.stopImmediatePropagation();
				break;
			default:
				inputCode((event as KeyboardEvent & { keyCode?: number }).keyCode || 0);
				input.value = codeToKey(event.code);
				break;
		}
	});

	api.input = input;
	let dataValue = 0;
	Object.assign(api, {
		dataValue: 0,
		inputEventEnabled: false,
		focusEventEnabled: false,
		blurEventEnabled: false
	});
	Object.defineProperty(api, 'dataValue', {
		configurable: true,
		get: () => dataValue,
		set: (value: number) => {
			dataValue = value;
		}
	});
	// 元素上保留同名视图（既有读取方仍按元素读）
	for (const key of [
		'input',
		'dataValue',
		'inputEventEnabled',
		'focusEventEnabled',
		'blurEventEnabled'
	] as const) {
		Object.defineProperty(box, key, {
			configurable: true,
			get: () => api[key],
			set: (value: unknown) => {
				api[key] = value as never;
			}
		});
	}
	el.appendChild(input);

	const read = function (): number {
		return api.dataValue ?? 0;
	};

	const write = function (code: number): void {
		api.dataValue = code;
		api.input!.value = String(code);
	};

	const inputCode = function (code: number): void {
		if (api.dataValue !== code) {
			write(code);
			if (api.inputEventEnabled) {
				const inputEvent = new InputEvent('input') as InputEvent & {
					value: number;
				};
				inputEvent.value = api.dataValue ?? 0;
				box.dispatchEvent(inputEvent);
			}
			dispatchChangeEvent(box);
		}
	};

	const enable = function (): void {
		if (removeClass(box, 'disabled')) {
			showChildNodes(box);
		}
	};

	const disable = function (): void {
		if (addClass(box, 'disabled')) {
			hideChildNodes(box);
		}
	};

	const getFocus = function (mode: string): HTMLInputElement {
		setTimeout(() => {
			input.focus();
			switch (mode) {
				case 'all':
					input.select();
					break;
				case 'end':
					if (typeof input.selectionStart === 'number') {
						input.setSelectionRange(input.value.length, input.value.length);
					}
					break;
			}
		});
		return input;
	};

	const on = function (
		type: string,
		listener: (event: Event) => void,
		listenerOptions?: boolean | AddEventListenerOptions
	): void {
		box.addEventListener(type, listener as EventListener, listenerOptions);
		switch (type) {
			case 'input':
				api.inputEventEnabled = true;
				break;
			case 'focus':
				if (!api.focusEventEnabled) {
					api.focusEventEnabled = true;
					input.addEventListener('focus', () => {
						box.dispatchEvent(new FocusEvent('focus'));
					});
				}
				break;
			case 'blur':
				if (!api.blurEventEnabled) {
					api.blurEventEnabled = true;
					input.addEventListener('blur', () => {
						box.dispatchEvent(new FocusEvent('blur'));
					});
				}
				break;
		}
	};

	Object.assign(api, { read, write, inputCode, enable, disable, getFocus, on });
	setElementApi(box, api);

	if (options.modelValue) {
		write(options.modelValue);
	}
	if (options.disabled) {
		disable();
	}

	return api;
}

export function createKeyboardBoxElement(
	options?: KeyboardBoxApiOptions
): ControlPair<KeyboardBoxApi> {
	const el = document.createElement('div');
	el.className = 'keyboard-box';
	return { root: el, api: attachKeyboardBoxApi(el, options) };
}
