import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { addClass, removeClass, hasClass, dispatchChangeEvent } from '../../../utils/dom';
import { createPayloadEvent } from '../../../utils/payload-event';

export interface CheckBoxApiOptions {
	standard?: boolean;
	modelValue?: boolean;
	disabled?: boolean;
}

export interface CheckBoxApi {
	dataValue: boolean | null;
	relations: HTMLElement[];
	read(...args: unknown[]): boolean;
	write(...args: unknown[]): void;
	input(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	relate(...args: unknown[]): void;
	on(...args: unknown[]): void;
	keydown: (event: KeyboardEvent & { cmdOrCtrlKey?: boolean }) => void;
	pointerdown: (event: PointerEvent) => void;
	mouseclick: (event: Event) => void;
}

const enableElement = (element: HTMLElement & { enable?: () => void }): void => {
	if (typeof element.enable === 'function') {
		element.enable();
	} else {
		element.classList?.remove('disabled');
	}
};

const disableElement = (element: HTMLElement & { disable?: () => void }): void => {
	if (typeof element.disable === 'function') {
		element.disable();
	} else {
		element.classList?.add('disabled');
	}
};

export function attachCheckBoxApi(el: HTMLElement, options: CheckBoxApiOptions = {}): CheckBoxApi {
	const existing = getElementApi<CheckBoxApi>(el);
	if (existing) return existing;
	const box = el;

	const standard = options.standard ?? hasClass(box, 'standard');
	let dataValue = false;
	let relations: HTMLElement[] = [];
	let writeEventEnabled = false;
	let inputEventEnabled = false;

	const toggleRelatedElements = (): void => {
		if (!hasClass(box, 'disabled') && dataValue) {
			for (const element of relations) {
				enableElement(element);
			}
		} else {
			for (const element of relations) {
				disableElement(element);
			}
		}
	};

	Object.defineProperty(box, 'dataValue', {
		configurable: true,
		get: () => dataValue
	});

	const write = function (value: boolean): void {
		dataValue = !!value;
		if (dataValue) addClass(box, 'selected');
		else removeClass(box, 'selected');
		if (!hasClass(box, 'disabled')) {
			toggleRelatedElements();
		}
		if (writeEventEnabled) {
			const writeEvent = createPayloadEvent('write', {} as { value: boolean });
			writeEvent.value = dataValue;
			box.dispatchEvent(writeEvent);
		}
	};

	const read = function (): boolean {
		return dataValue;
	};

	const input = function (value: boolean): void {
		if (dataValue !== value) {
			write(value);
			if (inputEventEnabled) {
				const inputEvent = createPayloadEvent('input', {} as { value: boolean }, {
					bubbles: true
				});
				inputEvent.value = dataValue;
				box.dispatchEvent(inputEvent);
			}
			dispatchChangeEvent(box);
		}
	};

	const enable = function (): void {
		if (removeClass(box, 'disabled')) {
			toggleRelatedElements();
		}
	};

	const disable = function (): void {
		if (addClass(box, 'disabled')) {
			toggleRelatedElements();
		}
	};

	const relate = function (elements: HTMLElement[]): void {
		relations = elements;
	};

	const on = function (
		type: string,
		listener: (event: Event) => void,
		listenerOptions?: boolean | AddEventListenerOptions
	): void {
		box.addEventListener(type, listener as EventListener, listenerOptions);
		switch (type) {
			case 'write':
				writeEventEnabled = true;
				break;
			case 'input':
				inputEventEnabled = true;
				break;
		}
	};

	const keydown = function (event: KeyboardEvent & { cmdOrCtrlKey?: boolean }): void {
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter':
				if (!event.cmdOrCtrlKey && !hasClass(box, 'disabled')) {
					event.stopPropagation();
					mouseclick(event);
				}
				break;
		}
	};

	const pointerdown = function (event: PointerEvent): void {
		switch (event.button) {
			case 0:
				if (document.activeElement !== document.body) {
					(document.activeElement as HTMLElement).blur();
				}
				input(!read());
				break;
		}
	};

	const mouseclick = function (_event: Event): void {
		input(!read());
	};

	const api: CheckBoxApi = {
		get dataValue() {
			return dataValue;
		},
		set dataValue(value: boolean | null) {
			dataValue = !!value;
		},
		get relations() {
			return relations;
		},
		set relations(value: HTMLElement[]) {
			relations = value;
		},
		write,
		read,
		input,
		enable,
		disable,
		relate,
		on,
		keydown,
		pointerdown,
		mouseclick
	};
	setElementApi(box, api);

	box.addEventListener('keydown', keydown as EventListener);
	if (standard) {
		const standardMark = document.createElement('span');
		addClass(standardMark, 'check-mark');
		box.tabIndex = 0;
		box.insertBefore(standardMark, box.childNodes[0] || null);
		box.addEventListener('click', mouseclick);
	} else {
		box.addEventListener('pointerdown', pointerdown as EventListener);
	}

	if (options.modelValue) {
		write(options.modelValue);
	}
	if (options.disabled) {
		disable();
	}

	return api;
}

export function createCheckBoxElement(options?: CheckBoxApiOptions): ControlPair<CheckBoxApi> {
	const el = document.createElement('div');
	el.className = 'check-box';
	return { root: el, api: attachCheckBoxApi(el, options) };
}
