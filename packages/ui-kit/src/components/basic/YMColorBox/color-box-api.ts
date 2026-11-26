import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { addClass, removeClass, dispatchChangeEvent } from '../../../utils/dom';
import { createPayloadEvent } from '../../../utils/payload-event';

export interface ColorBoxApiOptions {
	modelValue?: string;
	disabled?: boolean;
	colorPicker?: ((box: ColorBoxApi) => void) | null;
}

export interface ColorBoxApi {
	foreground: HTMLElement;
	dataValue: string | null;
	inputEventEnabled: boolean;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	input(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	on(...args: unknown[]): void;
	keydown(event: KeyboardEvent): void;
	mouseclick(event: Event): void;
}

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

export function attachColorBoxApi(el: HTMLElement, options: ColorBoxApiOptions = {}): ColorBoxApi {
	const existing = getElementApi<ColorBoxApi>(el);
	if (existing) return existing;
	const box = el;

	const background = document.createElement('div');
	addClass(background, 'box');
	addClass(background, 'color-box-background');
	const foreground = document.createElement('div');
	addClass(foreground, 'box');
	addClass(foreground, 'color-box-foreground');

	let dataValue = '';
	/** 字段在 api 上；元素只留同名视图（既有读取方仍按元素读） */
	const api = {} as ColorBoxApi;
	const mirrorFieldToElement = (key: 'dataValue' | 'inputEventEnabled' | 'foreground'): void => {
		Object.defineProperty(box, key, {
			configurable: true,
			get: () => api[key],
			set: (value: unknown) => {
				api[key] = value as never;
			}
		});
	};

	box.appendChild(background);
	box.appendChild(foreground);
	box.tabIndex = 0;

	const read = function (): string {
		return api.dataValue ?? '';
	};

	const write = function (color: string): void {
		api.dataValue = color;
		const r = parseInt(color.slice(0, 2), 16);
		const g = parseInt(color.slice(2, 4), 16);
		const b = parseInt(color.slice(4, 6), 16);
		const a = parseInt(color.slice(6, 8), 16) / 255;
		foreground.style.backgroundColor = `rgba(${r}, ${g}, ${b}, ${a})`;
	};

	const input = function (color: string): void {
		if (api.dataValue !== color) {
			write(color);
			if (api.inputEventEnabled) {
				const input = createPayloadEvent(
					'input',
					{} as {
						value: string;
					}
				);
				input.value = api.dataValue ?? '';
				box.dispatchEvent(input);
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
		}
	};

	const keydown = function (event: KeyboardEvent): void {
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter':
				if (!(event as KeyboardEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey) {
					event.stopPropagation();
					mouseclick(event);
				}
				break;
		}
	};

	const mouseclick = function (_event: Event): void {
		options.colorPicker?.(api);
	};

	Object.assign(api, {
		foreground,
		dataValue,
		inputEventEnabled: false,
		read,
		write,
		input,
		enable,
		disable,
		on,
		keydown,
		mouseclick
	});
	mirrorFieldToElement('foreground');
	mirrorFieldToElement('dataValue');
	mirrorFieldToElement('inputEventEnabled');
	setElementApi(box, api);

	box.addEventListener('keydown', keydown as EventListener);
	box.addEventListener('click', mouseclick);

	if (options.modelValue) {
		write(options.modelValue);
	}
	if (options.disabled) {
		disable();
	}

	return api;
}

export function createColorBoxElement(options?: ColorBoxApiOptions): ControlPair<ColorBoxApi> {
	const el = document.createElement('div');
	el.className = 'color-box';
	return { root: el, api: attachColorBoxApi(el, options) };
}
