import {
	createSelectBoxElement,
	elementDataOf,
	type ControlPair,
	type SelectBoxApi
} from '@yami/ui-kit';
import { Select } from '@app/components/select-list';

export function createSelectBox(): ControlPair<SelectBoxApi> {
	return createSelectBoxElement({ popup: (box) => Select.open(box) });
}

export function selectBoxSetItemNames(
	box: {
		dataItems: Array<{ name?: string; tip?: string; value: string | number }> | null;
		dataValue?: unknown;
		update?: (...args: unknown[]) => unknown;
	},
	options: Record<string, string | { name?: string; tip?: string }>
): void {
	const data = elementDataOf<{
		dataItems?: Array<{ name?: string; tip?: string; value: string | number }> | null;
	}>(box);
	for (const item of data.dataItems ?? []) {
		const key = item.value;
		const option = options[key];
		switch (typeof option) {
			case 'string':
				item.name = option;
				continue;
			case 'object':
				if (option && 'name' in option) {
					item.name = option.name;
				}
				if (option && 'tip' in option) {
					item.tip = typeof option.tip === 'string' ? option.tip : option.name;
				}
				continue;
		}
	}
	if (box.dataValue !== null && typeof box.update === 'function') {
		box.update();
	}
}
