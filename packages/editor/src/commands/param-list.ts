import { reactive } from 'vue';
import { read } from '@app/utils/element-utils';
import { Window } from '@app/tools/window-object.ts';
import { requestFocus } from '@app/directives/focus';

export interface ParamKeyValueItem {
	key: string | { key: string };
	value: string | { key: string };
	[k: string]: unknown;
}

export const paramKeyValueForm = reactive<ParamKeyValueItem>({
	key: '',
	value: ''
});

function formatValue(value: unknown): string {
	if (typeof value === 'string') return value;
	if (value === null || value === undefined) return '';
	if (typeof value === 'object') {
		if ('key' in (value as Record<string, unknown>)) {
			const item = value as { type?: string; key?: string };
			return `${item.type ?? 'local'}.${item.key ?? ''}`;
		}
		return JSON.stringify(value);
	}
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
		return String(value);
	}
	return '';
}

export const ParamKeyValueBind = {
	target: null as { save?: () => unknown } | null,
	type: null as string | null,
	initialize(): void {
		this.target = null;
		this.type = 'param-list';
	},
	parse(item: ParamKeyValueItem): string {
		return `${formatValue(item?.key)} = ${formatValue(item?.value)}`;
	},
	open(item: ParamKeyValueItem | null): void {
		Window.open!('request-keyValue');
		paramKeyValueForm.key = item?.key ?? '';
		paramKeyValueForm.value = item?.value ?? '';
		requestFocus('request-keyValue-key');
	},
	save(): ParamKeyValueItem | undefined {
		if (!paramKeyValueForm.key) {
			requestFocus('request-keyValue-key');
			return undefined;
		}
		const data = {
			key: paramKeyValueForm.key,
			value: paramKeyValueForm.value
		};
		const current = this.target ? (read(this.target) as ParamKeyValueItem[] | null) : null;
		if (Array.isArray(current)) {
			const index = current.findIndex((item) => item?.key === data.key);
			if (index >= 0 && current[index]?.value !== data.value) {
				current.splice(index, 1, data);
			}
		}
		Window.close!('request-keyValue');
		return data;
	},
	confirm(): unknown {
		return this.target?.save?.();
	}
};
