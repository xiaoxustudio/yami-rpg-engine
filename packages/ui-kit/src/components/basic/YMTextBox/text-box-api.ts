import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { elementDataOf } from '../../../utils/element-data';
import { createTextBoxCore } from './text-box-core';
import { onLocalize } from '../../../utils/localize-event';

export interface TextBoxApiOptions {
	id?: string;
	modelValue?: string;
	disabled?: boolean;
}

export interface TextBoxApi {
	input?: HTMLInputElement;
	lastText: string;
	hiddenNodes: HTMLElement[];
	read(...args: unknown[]): string;
	write(...args: unknown[]): void;
	insert(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	focus(...args: unknown[]): void;
	getFocus(...args: unknown[]): unknown;
	setPlaceholder(...args: unknown[]): void;
	setMaxLength(...args: unknown[]): void;
	fitContent(...args: unknown[]): void;
	deleteInputContent(...args: unknown[]): void;
	addCloseButton(...args: unknown[]): void;
	addKeydownFilter(fn: (event: KeyboardEvent) => boolean): void;
	on(...args: unknown[]): void;
}

export function attachTextBoxApi(el: HTMLElement, options: TextBoxApiOptions = {}): TextBoxApi {
	const existing = getElementApi<TextBoxApi>(el);
	if (existing) return existing;
	const box = el;
	const api = {} as TextBoxApi;

	const input = document.createElement('input');
	input.className = 'text-box-input';
	input.type = 'text';
	box.appendChild(input);
	api.input = input;
	// 元素上保留同名视图：选择器 / 动画 / 属性窗口等 DOM 消费者按元素读 input
	Object.defineProperty(box, 'input', {
		configurable: true,
		get: () => api.input,
		set: (value: HTMLInputElement | undefined) => {
			api.input = value;
		}
	});

	const data = elementDataOf<TextBoxApi>(box);
	data.lastText = '';
	data.hiddenNodes = [];

	let isEditing = false;
	const keydownFilters: ((event: KeyboardEvent) => boolean)[] = [];

	const core = createTextBoxCore({
		getRoot: () => box,
		getInput: () => input
	});
	const {
		read,
		insert,
		enable,
		disable,
		focus,
		getFocus,
		setPlaceholder,
		setMaxLength,
		fitContent,
		deleteInputContent
	} = core;

	const write = (value: string): void => {
		input.value = value;
		data.lastText = value;
	};
	const addCloseButton = (): void => {
		const close = document.createElement('button');
		close.className = 'text-box-close';
		close.textContent = '×';
		close.addEventListener('click', () => {
			write('');
			box.dispatchEvent(new Event('change', { bubbles: true }));
		});
		box.appendChild(close);
	};
	const addKeydownFilter = (fn: (event: KeyboardEvent) => boolean): void => {
		keydownFilters.push(fn);
	};
	const on = (
		type: string,
		listener: (event: Event) => void,
		listenerOptions?: boolean | AddEventListenerOptions
	): void => {
		box.addEventListener(type, listener as EventListener, listenerOptions);
	};

	input.addEventListener('compositionstart', () => {
		isEditing = true;
	});
	input.addEventListener('compositionend', () => {
		isEditing = false;
	});
	input.addEventListener(
		'keydown',
		(e) => {
			if (isEditing) {
				switch (e.code) {
					case 'Escape':
					case 'Enter':
						e.stopPropagation();
						return;
				}
			}
			for (const fn of keydownFilters) {
				if (fn(e)) {
					e.stopPropagation();
					e.preventDefault();
					return;
				}
			}
		},
		{ capture: true }
	);
	input.addEventListener('input', () => {
		data.lastText = read();
	});
	input.addEventListener('change', () => {
		box.dispatchEvent(new Event('change', { bubbles: true }));
	});

	// 本地化：占位符由控件自己应用，元素上不再需要 setPlaceholder 方法
	onLocalize(box, (detail) => {
		if (detail.kind === 'placeholder' && detail.text !== undefined) setPlaceholder(detail.text);
	});

	Object.assign(api, {
		read,
		write,
		insert,
		enable,
		disable,
		focus,
		getFocus,
		setPlaceholder,
		setMaxLength,
		fitContent,
		deleteInputContent,
		addCloseButton,
		addKeydownFilter,
		on
	});
	Object.defineProperties(api, {
		lastText: {
			get: () => data.lastText,
			set: (value: string) => {
				data.lastText = value;
			}
		},
		hiddenNodes: {
			get: () => data.hiddenNodes,
			set: (value: HTMLElement[]) => {
				data.hiddenNodes = value;
			}
		}
	});
	setElementApi(box, api);

	if (options.modelValue !== undefined) {
		write(options.modelValue);
	}
	if (options.disabled) {
		disable();
	}

	return api;
}

export function createTextBoxElement(options?: TextBoxApiOptions): ControlPair<TextBoxApi> {
	const el = document.createElement('div');
	el.className = 'text-box';
	if (options?.id) el.id = options.id;
	return { root: el, api: attachTextBoxApi(el, options) };
}
