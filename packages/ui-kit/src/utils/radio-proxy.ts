import { addClass, removeClass, hasClass, dispatchChangeEvent } from './dom';
import {
	disableElement as disableElementCapability,
	enableElement as enableElementCapability
} from './element-capabilities';
import { elementDataOf, elementDataValueOf } from './element-data';

export type RadioRelationTarget = HTMLElement & {
	enable?(): void;
	disable?(): void;
};

export interface RadioRelationHandle {
	enable?(): void;
	disable?(): void;
	root?: HTMLElement | null;
}

export interface RadioRelationEntry {
	case: unknown;
	targets: (RadioRelationTarget | RadioRelationHandle | null)[];
}

export type RadioProxyElement = HTMLElement & {
	dataValue: unknown;
	relations: RadioRelationEntry[];
	cancelable: boolean;
	writeEventEnabled: boolean;
	inputEventEnabled: boolean;
	read(...args: unknown[]): unknown;
	write(...args: unknown[]): void;
	input(...args: unknown[]): void;
	reset(...args: unknown[]): void;
	enable(...args: unknown[]): void;
	disable(...args: unknown[]): void;
	relate(...args: unknown[]): void;
	toggleRelatedElements(): void;
	on(...args: unknown[]): void;
	readonly group: RadioProxyElement[];
};

export const radioProxyMap: Record<string, RadioProxyElement> = {};

export const RadioProxy = { map: radioProxyMap };

/** 读取组内成员的 `dataValue`：radio-box 元素走 own 属性，radio-proxy 走元素数据。 */
const memberDataValue = (el: RadioProxyElement): unknown => elementDataValueOf(el);

const subtract = <T>(a: T[], b: T[]): T[] => {
	const differences: T[] = [];
	const length = a.length;
	for (let i = 0; i < length; i++) {
		if (b.indexOf(a[i]) === -1) {
			differences.push(a[i]);
		}
	}
	return differences;
};

export function attachRadioProxyApi(el: HTMLElement): void {
	const proxy = el as RadioProxyElement;
	const data = elementDataOf<RadioProxyElement>(proxy);
	data.dataValue = null;
	data.relations = [];
	proxy.cancelable = false;
	proxy.writeEventEnabled = false;
	proxy.inputEventEnabled = false;

	proxy.read = function (): unknown {
		return data.dataValue;
	};

	Object.defineProperty(proxy, 'group', {
		configurable: true,
		get: (): RadioProxyElement[] =>
			Array.from(document.getElementsByName(proxy.id)) as RadioProxyElement[]
	});

	proxy.write = function (value: unknown): void {
		const elements = document.getElementsByName(proxy.id) as NodeListOf<RadioProxyElement>;
		for (const element of elements) {
			if (memberDataValue(element) === value) {
				addClass(element as HTMLElement, 'selected');
				data.dataValue = value;
			} else {
				removeClass(element as HTMLElement, 'selected');
			}
		}
		if (!hasClass(proxy, 'disabled')) {
			proxy.toggleRelatedElements();
		}
		if (proxy.writeEventEnabled) {
			const write = new Event('write') as Event & {
				value: unknown;
			};
			write.value = data.dataValue;
			proxy.dispatchEvent(write);
		}
	};

	proxy.input = function (value: unknown): void {
		const lastValue = data.dataValue;
		if (lastValue !== value) {
			proxy.write(value);
			if (proxy.inputEventEnabled) {
				const input = new Event('input') as Event & {
					value: unknown;
					lastValue: unknown;
				};
				input.value = data.dataValue;
				input.lastValue = lastValue;
				proxy.dispatchEvent(input);
			}
			dispatchChangeEvent(proxy);
		}
	};

	proxy.reset = function (): void {
		if (data.dataValue !== null) {
			const elements = document.getElementsByName(proxy.id) as NodeListOf<RadioProxyElement>;
			for (const element of elements) {
				if (memberDataValue(element) === data.dataValue) {
					removeClass(element as HTMLElement, 'selected');
					break;
				}
			}
			data.dataValue = null;
		}
	};

	proxy.enable = function (): void {
		if (removeClass(proxy, 'disabled')) {
			const elements = document.getElementsByName(proxy.id);
			for (const element of elements) {
				removeClass(element as HTMLElement, 'disabled');
			}
			proxy.toggleRelatedElements();
		}
	};

	proxy.disable = function (): void {
		if (addClass(proxy, 'disabled')) {
			const elements = document.getElementsByName(proxy.id);
			for (const element of elements) {
				addClass(element as HTMLElement, 'disabled');
			}
			proxy.toggleRelatedElements();
		}
	};

	proxy.relate = function (entries: RadioRelationEntry[]): void {
		data.relations = entries;
	};

	proxy.toggleRelatedElements = function (): void {
		const applyTarget = (
			target: RadioRelationTarget | RadioRelationHandle | null,
			visible: boolean
		): void => {
			if (!target) return;
			if (target instanceof HTMLElement) {
				if (visible) enableElementCapability(target);
				else disableElementCapability(target);
				return;
			}
			if (visible) target.enable?.();
			else target.disable?.();
		};
		if (data.relations.length !== 0) {
			if (!hasClass(proxy, 'disabled')) {
				const entries = data.relations;
				const selection = entries.find((entry) => entry.case === data.dataValue);
				for (const entry of entries) {
					if (entry.case === data.dataValue) {
						for (const element of entry.targets) {
							applyTarget(element, true);
						}
					} else {
						for (const element of selection
							? subtract(entry.targets, selection.targets)
							: entry.targets) {
							applyTarget(element, false);
						}
					}
				}
			} else {
				const entries = data.relations;
				for (const entry of entries) {
					for (const element of entry.targets) {
						applyTarget(element, false);
					}
				}
			}
		}
	};

	proxy.on = function (
		type: string,
		listener: (event: Event) => void,
		options?: boolean | AddEventListenerOptions
	): void {
		proxy.addEventListener(type, listener as EventListener, options);
		switch (type) {
			case 'write':
				proxy.writeEventEnabled = true;
				break;
			case 'input':
				proxy.inputEventEnabled = true;
				break;
		}
	};
}

export function createRadioProxy(): HTMLElement {
	const el = document.createElement('div');
	el.className = 'radio-proxy';
	el.style.display = 'none';
	attachRadioProxyApi(el);
	return el;
}
