import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';
import { elementDataOf } from '../../../utils/element-data';
import { addClass, removeClass, hasClass } from '../../../utils/dom';
import type { CustomBoxApi } from '../../business/YMCustomBox/custom-box-api';

/** 变量框元素：能力在 api 上，但 `type` / `filter` 这类自描述字段仍按元素读写 */
type VarBoxElement = HTMLElement & Pick<CustomBoxApi, 'type' | 'filter' | 'isPluginInput'>;
import { defVar } from '../YMNumberVar/number-var-api';

export interface FileVarApiOptions {
	customBoxFactory?: () => ControlPair<CustomBoxApi>;
	filter?: string | null;
	modelValue?: unknown;
	disabled?: boolean;
}

export interface FileVarApi {
	mode: string | null;
	fileBox: VarBoxElement | null;
	varBox?: VarBoxElement | null;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	switch(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	getFocus(mode?: string): void;
	keydown(event: KeyboardEvent): void;
	pointerdown(event: PointerEvent): void;
	on(...args: unknown[]): void;
}

export function attachFileVarApi(el: HTMLElement, options: FileVarApiOptions = {}): FileVarApi {
	const existing = getElementApi<FileVarApi>(el);
	if (existing) return existing;
	const box = el;
	const api = {} as FileVarApi;

	const factory = options.customBoxFactory;
	const data = elementDataOf<FileVarApi>(box);
	data.mode = null;
	data.fileBox = (factory?.()?.root ?? null) as VarBoxElement | null;
	data.varBox = (factory?.()?.root ?? null) as VarBoxElement | null;
	if (data.fileBox) {
		data.fileBox.type = 'file';
		data.fileBox.filter = options.filter ?? el.getAttribute('filter');
	}
	if (data.varBox) {
		data.varBox.type = 'variable';
		data.varBox.filter = 'string';
	}

	const readValue = function (): unknown {
		switch (data.mode) {
			case 'constant':
				return getElementApi<CustomBoxApi>(data.fileBox)?.read();
			case 'variable':
				return getElementApi<CustomBoxApi>(data.varBox)?.read();
		}
	};

	const writeValue = function (value: unknown): void {
		switch (typeof value) {
			case 'string':
				switchMode('constant');
				getElementApi<CustomBoxApi>(data.fileBox)?.write(value);
				getElementApi<CustomBoxApi>(data.varBox)?.write(defVar);
				break;
			case 'object':
				switchMode('variable');
				getElementApi<CustomBoxApi>(data.fileBox)?.write('');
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
					if (data.fileBox) box.appendChild(data.fileBox);
					if (focus) {
						data.fileBox?.focus();
					}
					break;
				case 'variable':
					data.fileBox?.remove();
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
			getElementApi<CustomBoxApi>(data.fileBox)?.enable();
			getElementApi<CustomBoxApi>(data.varBox)?.enable();
		}
	};

	const disable = function (): void {
		if (addClass(box, 'disabled')) {
			getElementApi<CustomBoxApi>(data.fileBox)?.disable();
			getElementApi<CustomBoxApi>(data.varBox)?.disable();
		}
	};

	const getFocus = function (_mode?: string): void {
		switch (data.mode) {
			case 'constant':
				return data.fileBox?.focus();
			case 'variable':
				return data.varBox?.focus();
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
		fileBox: {
			get: () => data.fileBox,
			set: (value: unknown) => {
				data.fileBox = value as never;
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

export function createFileVarElement(options?: FileVarApiOptions): ControlPair<FileVarApi> {
	const el = document.createElement('div');
	el.className = 'file-var';
	return { root: el, api: attachFileVarApi(el, options) };
}
