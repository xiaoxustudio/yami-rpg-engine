import { computed } from 'vue';
import { getWindowFormsStore } from '@app/stores/window-forms';
import { arrayListNodes } from '@app/composables/window-nodes';
import { getWindowHandle } from '@app/composables/window-handles';
import { h } from 'vue';
import { getWindowStore } from '@app/stores/window';
import { on, read } from '@app/utils/element-utils';
import { renderDetached } from '@app/utils/dom';
import { requestFocus } from '@app/directives/focus';
import { getYamiI18n } from '@app/i18n';
import { controlApiOfElement } from '@app/utils/control-instance';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { Command } from '@app/commands/command-object.ts';
import type { YamiElement } from '@app/types/element-api';
import { padZero } from '@app/utils/number';

export interface ArrayForm {
	values: unknown[];
}

export interface ArrayNumberForm {
	value: number;
}

export interface ArrayStringForm {
	value: string;
}

interface ArrayWindow {
	form: ArrayForm;
	numberForm: ArrayNumberForm;
	stringForm: ArrayStringForm;
	changed: boolean;
	open: (values: unknown[], callback: (value: unknown) => void) => void;
	confirm: () => void;
	markChanged: () => void;
	onWindowClose: (event: Event) => void;
	onWindowClosed: () => void;
	openNumber: (value: number) => void;
	confirmNumber: () => number;
	openString: (value: string) => void;
	confirmString: () => string;
}

const form: ArrayForm = {
	get values(): ArrayForm['values'] {
		return getWindowFormsStore().arrayForm.values;
	},
	set values(value: ArrayForm['values']) {
		getWindowFormsStore().arrayForm.values = value;
	}
};
const numberForm: ArrayNumberForm = {
	get value(): ArrayNumberForm['value'] {
		return getWindowFormsStore().arrayNumberForm.value;
	},
	set value(value: ArrayNumberForm['value']) {
		getWindowFormsStore().arrayNumberForm.value = value;
	}
};
const stringForm: ArrayStringForm = {
	get value(): ArrayStringForm['value'] {
		return getWindowFormsStore().arrayStringForm.value;
	},
	set value(value: ArrayStringForm['value']) {
		getWindowFormsStore().arrayStringForm.value = value;
	}
};
const changedState = computed<boolean>({
	get: () => getWindowFormsStore().arrayChanged,
	set: (value: boolean) => {
		getWindowFormsStore().arrayChanged = value;
	}
});
let callback: ((value: unknown) => void) | null = null;

const openForm = (values: unknown[], cb: (value: unknown) => void): void => {
	callback = cb;
	getWindowStore().open('arrayList');
	Object.assign(form, { values });
	requestFocus('arrayList-list');
};

const confirmForm = (): void => {
	changedState.value = false;
	callback?.(form.values);
	getWindowStore().close('arrayList');
};

const markChanged = (): void => {
	changedState.value = true;
};

const onWindowClose = (event: Event): void => {
	if (changedState.value) {
		event.preventDefault();
		const get = (key: string) => t('confirmation.' + key);
		getWindowStore().confirm(
			{
				message: get('closeUnsavedData')
			},
			[
				{
					label: get('yes'),
					click: () => {
						changedState.value = false;
						getWindowStore().close('arrayList');
					}
				},
				{
					label: get('no')
				}
			]
		);
	}
};

const onWindowClosed = (): void => {
	callback = null;
};

const openNumberForm = (value: number): void => {
	getWindowStore().open('arrayList-number');
	Object.assign(numberForm, { value });
	requestFocus('arrayList-number-value', 'all');
};

const confirmNumber = (): number => {
	const value = numberForm.value;
	getWindowStore().close('arrayList-number');
	return value;
};

const openStringForm = (value: string): void => {
	getWindowStore().open('arrayList-string');
	Object.assign(stringForm, { value });
	requestFocus('arrayList-string-value', 'all');
};

const confirmString = (): string => {
	const value = stringForm.value;
	getWindowStore().close('arrayList-string');
	return value;
};

export function useArrayWindow(): ArrayWindow {
	return {
		form,
		numberForm,
		stringForm,
		get changed() {
			return changedState.value;
		},
		open: openForm,
		confirm: confirmForm,
		markChanged,
		onWindowClose,
		onWindowClosed,
		openNumber: openNumberForm,
		confirmNumber,
		openString: openStringForm,
		confirmString
	};
}

interface ArrayListTarget {
	previousSibling: Node;
	filter: string;
	input?: (value: unknown) => void;
	[k: string]: unknown;
}

interface ArrayListInterface {
	parsers: Record<string, (value: unknown) => string>;
	defaults: Record<string, number | string>;
	windows: Record<string, string>;
	initialize(list: HTMLElement): void;
	parse(value: unknown, data: unknown, index: number): HTMLElement[];
	open(value: unknown): void;
	save(): unknown;
}

let targetState: ArrayListTarget | null = null;

const parsers: Record<string, (value: unknown) => string> = {
	number: (number: unknown) => (number as number | string).toString(),
	string: (string: unknown) => Command.parseMultiLineString!(string as string)
};

const defaults: Record<string, number | string> = {
	number: 0,
	string: ''
};

const windows: Record<string, string> = {
	number: 'arrayList-number',
	string: 'arrayList-string'
};

const listInterface: ArrayListInterface = {
	parsers,
	defaults,
	windows,
	initialize: function (this: unknown, _list: YamiElement) {
		// 列表窗口的「确认」按钮在组件内部（ui-kit），编辑器侧不再按 id 取元素挂监听
	},
	parse: function (value: unknown, data: unknown, index: number) {
		const { filter } = targetState!;
		const indexText = renderDetached(
			h(
				'div',
				{ class: 'array-index text' },
				padZero(index, (data as ArrayLike<unknown>).length, ' ') + ':'
			)
		);
		const valueText = renderDetached(
			h('div', { class: 'array-value text' }, listInterface.parsers[filter](value))
		);
		return [indexText, valueText];
	},
	open: function (value: unknown) {
		const { filter } = targetState!;
		value = value ?? listInterface.defaults[filter];
		if (filter === 'number') {
			openNumberForm(value as number);
		} else {
			openStringForm(value as string);
		}
	},
	save: function () {
		const { filter } = targetState!;
		if (filter === 'number') {
			return confirmNumber();
		}
		return confirmString();
	}
};

const getList = (): YamiElement => arrayListNodes.pickHandle('list')?.element() as YamiElement;

/** 列表方法在组件实例上（节点表存的是宿主元素）：按元素反查能力对象。 */
interface ArrayListListApi {
	bind?: (object: unknown) => void;
	clear?: () => unknown;
}

const getListApi = (): ArrayListListApi | null =>
	controlApiOfElement(getList()) as ArrayListListApi | null;

const initialize = (): void => {
	const list = getListApi();
	if (!list) return;
	list.bind?.(listInterface);

	on(arrayListNodes.pickHandle('frame'), 'close', windowClose);
	on(arrayListNodes.pickHandle('frame'), 'closed', windowClosed);
};

const open = (target: ArrayListTarget): void => {
	targetState = target;
	const label = target.previousSibling;
	const alias = label.textContent;
	// 窗口标题走帧句柄（`WindowFrame` 挂载时登记，元素上不再挂方法）
	getWindowHandle('arrayList')?.setTitle?.(alias ?? '');
	openForm(read(target).slice(), (value) => {
		targetState?.input?.(value);
	});
};

const windowClose = (event: Event): void => {
	onWindowClose(event);
};

const windowClosed = (_event: Event): void => {
	targetState = null;
	getListApi()?.clear?.();
	onWindowClosed();
};

const listChange = (_event?: Event): void => {
	markChanged();
};

const confirm = (_event: Event): void => {
	confirmForm();
};

export const ArrayList: {
	get list(): HTMLElement;
	target: ArrayListTarget | null;
	changed: boolean;
	interface: ArrayListInterface;
	initialize: (list?: HTMLElement) => void;
	open: (target: ArrayListTarget) => void;
	windowClose: (event: Event) => void;
	windowClosed: (event: Event) => void;
	listChange: (event?: Event) => void;
	confirm: (event: Event) => void;
} = {
	get list() {
		return getList();
	},
	target: null as ArrayListTarget | null,
	get changed() {
		return changedState.value;
	},
	interface: listInterface,
	initialize,
	open,
	windowClose,
	windowClosed,
	listChange,
	confirm
};
