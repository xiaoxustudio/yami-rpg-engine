import { elementDataOf } from '../../../utils/element-data';
import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { addClass } from '../../../utils/dom';
import { NumberHistory } from '../../../utils/history';
import { createNumberBoxCore } from './number-box-core';

export interface NumberBoxApiOptions {
	dom?: HTMLElement | null;
	min?: string;
	max?: string;
	step?: string;
	unit?: string | null;
	decimals?: number;
	modelValue?: string | number;
	disabled?: boolean;
	measureText?: ((text: string, font?: string) => { width: number }) | null;
}

export interface NumberBoxApi {
	input?: HTMLInputElement;
	focusEventEnabled: boolean;
	blurEventEnabled: boolean;
	read(...args: unknown[]): number;
	write(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	getFocus(mode?: string): void;
	on(...args: unknown[]): void;
	setDecimals(decimals: number): void;
}

interface NumberBoxData {
	decimals: number;
}

export interface HistoryInputElement extends HTMLInputElement {
	history: { reset(): void };
}

export function attachNumberBoxApi(
	el: HTMLElement,
	options: NumberBoxApiOptions = {}
): NumberBoxApi {
	const existing = getElementApi<NumberBoxApi>(el);
	if (existing) return existing;
	const box = el;
	const data = elementDataOf<NumberBoxData>(box);

	const input = document.createElement('input');
	addClass(input, 'number-box-input');
	input.type = 'number';
	input.min = '0';
	input.max = '0';
	input.step = '1';
	input.title = '';
	(input as HistoryInputElement).history = new NumberHistory(input);

	const api = {} as NumberBoxApi;
	const core = createNumberBoxCore(
		{
			getRoot: () => el,
			getInput: () => input
		},
		api
	);
	const { inputKeydown, inputWheel, readValue, enable, disable, getFocus, on } = core;

	input.addEventListener('keydown', inputKeydown);
	input.addEventListener('wheel', (event) => inputWheel(event, data.decimals), {
		passive: false
	});
	input.addEventListener('change', () => {
		input.value = String(readValue(data.decimals));
	});

	const src = options.dom instanceof HTMLElement ? options.dom : el;
	const min = options.min ?? src.getAttribute('min') ?? '0';
	const max = options.max ?? src.getAttribute('max') ?? '0';
	const step = options.step ?? src.getAttribute('step') ?? '1';
	const unit = options.unit !== undefined ? options.unit : src.getAttribute('unit');
	const decimals = options.decimals ?? (parseInt(src.getAttribute('decimals') ?? '') || 0);

	input.min = min;
	input.max = max;
	input.step = step;

	data.decimals = decimals;

	el.appendChild(input);

	const measure = options.measureText ?? null;
	if (el.childNodes.length > 1) {
		const label = el.childNodes[0]?.textContent ?? '';
		const font = 'var(--ym-font-mono)';
		const padding = (measure ? measure(label, font).width : label.length * 8) + 8;
		input.style.paddingLeft = `${padding}px`;
	}

	if (unit !== null) {
		const unitText = document.createElement('div');
		const font = 'var(--ym-font-mono)';
		const padding = (measure ? measure(unit, font).width : unit.length * 8) + 8;
		addClass(unitText, 'unit');
		addClass(unitText, 'text');
		unitText.textContent = unit;
		el.insertBefore(unitText, input);
		input.style.paddingRight = `${padding}px`;
	}

	const read = (): number => readValue(data.decimals);

	const write = (value: string | number): void => {
		core.write(value, data.decimals);
	};
	const setDecimals = (decimals: number): void => {
		data.decimals = decimals;
	};

	Object.assign(api, {
		input,
		focusEventEnabled: false,
		blurEventEnabled: false,
		read,
		write,
		enable,
		disable,
		getFocus,
		on,
		setDecimals
	});
	// 元素上保留同名视图（既有读取方仍按元素读）
	for (const key of ['input', 'focusEventEnabled', 'blurEventEnabled'] as const) {
		Object.defineProperty(box, key, {
			configurable: true,
			get: () => api[key],
			set: (value: unknown) => {
				api[key] = value as never;
			}
		});
	}
	setElementApi(box, api);

	if (options.modelValue !== undefined && options.modelValue !== null) {
		write(options.modelValue);
	}
	if (options.disabled) {
		disable();
	}

	return api;
}

export function createNumberBoxElement(options?: NumberBoxApiOptions): ControlPair<NumberBoxApi> {
	const el = document.createElement('div');
	el.className = 'number-box';
	return { root: el, api: attachNumberBoxApi(el, options) };
}
