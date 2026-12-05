import type { ControlApi } from './control-refs';
import {
	clear as clearElement,
	elementOf,
	read as readElement,
	write as writeElement
} from '@app/utils/element-utils';
import { hide, show } from '@app/utils/dom';

export interface EngineNodeHandle {
	readonly key: string;
	element(): HTMLElement | null;
	isConnected(): boolean;
	read(): unknown;
	write(value: unknown): void;
	clear(): void;
	focus(): void;
	setVisible(visible: boolean): void;
	on(type: string, listener: (event: Event) => void, options?: AddEventListenerOptions): void;
}

export function engineNodeHandleOf(target: unknown, key: string): EngineNodeHandle {
	const control = target instanceof HTMLElement || target == null ? null : (target as ControlApi);
	const element = (): HTMLElement | null => {
		const el = elementOf(target);
		return el instanceof HTMLElement ? el : null;
	};
	return {
		key,
		element,
		isConnected: () => element()?.isConnected === true,
		read: () => {
			if (control?.read) return control.read();
			const el = element();
			return el ? readElement(el) : undefined;
		},
		write: (value) => {
			if (control?.write) {
				control.write(value);
				return;
			}
			const el = element();
			if (el) writeElement(el, value);
		},
		clear: () => {
			if (control?.clear) {
				control.clear();
				return;
			}
			const el = element();
			if (el) clearElement(el);
		},
		focus: () => {
			if (control?.focus) {
				control.focus();
				return;
			}
			if (control?.getFocus) {
				control.getFocus();
				return;
			}
			element()?.focus();
		},
		setVisible: (visible) => {
			if (control?.setRelatedVisible) {
				control.setRelatedVisible(visible);
				return;
			}
			const el = element();
			if (!el) return;
			if (visible) show(el);
			else hide(el);
		},
		on: (type, listener, options) => {
			if (control?.on) {
				control.on(type, listener, options);
				return;
			}
			element()?.addEventListener(type, listener, options);
		}
	};
}
