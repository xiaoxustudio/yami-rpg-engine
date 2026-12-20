import { elementDataOf, elementDataValueOf } from '../../../utils/element-data';

export interface SelectItem {
	value: unknown;
	name: string;
	tip?: string;
}

export type SelectTarget = HTMLElement & {
	dataItems: SelectItem[];
	dataValue: unknown;
	input(...args: unknown[]): void;
};

export const targetItems = (target: SelectTarget): SelectItem[] =>
	elementDataOf<{ dataItems: SelectItem[] }>(target).dataItems ?? [];

export const targetValue = (target: SelectTarget): unknown => {
	const data = elementDataOf<{ read?: () => unknown }>(target);
	if (typeof data.read === 'function') return data.read();
	return elementDataValueOf(target);
};

export const commitTargetInput = (target: SelectTarget | null, value: unknown): void => {
	if (target === null || target === undefined) return;
	const data = elementDataOf<{ input?: (value: unknown) => void }>(target);
	if (typeof data.input === 'function') {
		data.input(value);
		return;
	}
	if (typeof target.input === 'function') target.input(value);
};
