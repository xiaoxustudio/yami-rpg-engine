import { variableNodes } from '@app/composables/variable-nodes';
import { textBoxApiOf } from '@app/utils/text-box-api';
import { getListConfig } from '@open-yami/ui-kit';
import { on, hide, read, write } from '@app/utils/element-utils.ts';
import { RadioProxy } from '@open-yami/ui-kit';
import { History } from '@app/tools/history.ts';
import { Reference } from '@app/log/related-references.ts';
import { bindListClipboardMethods } from '@app/tools/list-clipboard-methods.ts';
import type { PageManagerApi } from '@open-yami/ui-kit';
import { getVariableStore, variableStateKeys } from '@app/stores/variable';
import type { VariableItemShape } from '@app/stores/variable';
import type { YamiElement } from '@app/types/element-api';
import { treeListOf, type TreeListElement } from '@app/components/tree-list.ts';
import type { YamiMouseEvent } from '@app/types/editor-event';
import type { ControlApi } from '@app/composables/control-refs';
import { controlApiOfElement } from '@app/utils/control-instance';

interface VariableModule {
	list: TreeListElement;
	panel: YamiElement;
	manager: PageManagerApi;
	searcher: ControlApi;
	inputs: {
		name: YamiElement | null;
		value: YamiElement | null;
		number: YamiElement | null;
		string: YamiElement | null;
		note: YamiElement | null;
		boolean: { read: unknown };
		type: { write: unknown };
		sort?: unknown;
		[k: string]: unknown;
	};
	initialize: (() => void) | null;
	open: ((target?: unknown) => void) | null;
	undo: () => void;
	redo: () => void;
	createId: () => string;
	register: (item: unknown) => void;
	unregister: (item: unknown) => void;
	getVariableById: ((id: string) => unknown) | null;
	openPropertyPanel: (variable: unknown) => void;
	closePropertyPanel: (this: typeof Variable) => void;
	unpackVariables: (() => unknown) | null;
	packVariables: (() => unknown) | null;
	saveHistory: (item: unknown, key: string, value: unknown) => void;
	windowClose: ((event: Event) => void) | null;
	windowClosed: ((event: Event) => void) | null;
	keydown: ((event: Event) => void) | null;
	listKeydown: ((event: KeyboardEvent) => void) | null;
	listPointerdown: ((event: PointerEvent) => void) | null;
	listSelect: ((event: YamiMouseEvent) => void) | null;
	listRecord: ((event: YamiMouseEvent) => void) | null;
	listPopup: ((event: YamiMouseEvent) => void) | null;
	listOpen: ((event: YamiMouseEvent) => void) | null;
	nameInput: ((event: Event) => void) | null;
	sortWrite: ((event: Event) => void) | null;
	sortInput: ((event: Event) => void) | null;
	typeWrite: ((event: Event) => void) | null;
	typeInput: ((event: Event) => void) | null;
	valueInput: ((event: Event) => void) | null;
	noteInput: ((event: Event) => void) | null;
	panelKeydown: ((event: KeyboardEvent) => void) | null;
	searcherInput: ((event: InputEvent) => void) | null;
	confirm: (event?: Event) => void;
	apply: ((event?: Event) => void) | null;
	list_saveScroll: () => void;
	list_restoreScroll: () => void;
	list_cancelSearch: () => void;
	list_createFolder: () => VariableItemShape;
	list_createVariable: () => VariableItemShape;
	list_onCreate: (item: unknown) => void;
	list_onDelete: (item: unknown) => void;
	list_onResume: (item: unknown) => void;
	_listMethodsLoaded: boolean;
	target: { getFocus?: () => void } | null;
	idMap: Record<string, boolean>;
	history: History;
	[k: string]: unknown;
}

type VariableLiteral = Omit<VariableModule, 'target' | 'idMap' | 'history'>;

const variable = {
	inputs: {
		name: null,
		value: null,
		number: null,
		string: null,
		note: null,
		boolean: { read: null },
		type: { write: null }
	},
	initialize: null,
	open: null,
	getVariableById: null,
	unpackVariables: null,
	packVariables: null,
	windowClose: null,
	windowClosed: null,
	keydown: null,
	listKeydown: null,
	listPointerdown: null,
	listSelect: null,
	listRecord: null,
	listPopup: null,
	listOpen: null,
	nameInput: null,
	sortWrite: null,
	sortInput: null,
	typeWrite: null,
	typeInput: null,
	valueInput: null,
	noteInput: null,
	panelKeydown: null,
	searcherInput: null,
	apply: null,
	_listMethodsLoaded: false
} satisfies Partial<VariableLiteral> as VariableLiteral;

export const Variable = variable as VariableModule;

function ensureDomBound() {
	if (Variable.list) return;
	const list = variableNodes.pickHandle('list')?.element() as YamiElement;
	if (!list) return;
	Variable.list = treeListOf(list)!;
	Variable.panel = variableNodes.pickHandle('properties')?.element() as YamiElement;
	hide(Variable.panel);
	Variable.manager = variableNodes
		.pickHandle('valueManager')
		?.element() as unknown as PageManagerApi;
	Variable.searcher =
		(variableNodes.getTarget('searcher') as ControlApi | null) ??
		(controlApiOfElement(
			variableNodes.pickHandle('searcher')?.element()
		) as ControlApi | null) ??
		({} as ControlApi);
	Variable.inputs.name = variableNodes.pickHandle('name')?.element() as YamiElement;
	Variable.inputs.value = variableNodes.pickHandle('valueBox')?.element() as YamiElement;
	Variable.inputs.number = variableNodes.pickHandle('valueNumber')?.element() as YamiElement;
	Variable.inputs.string = variableNodes.pickHandle('valueString')?.element() as YamiElement;
	Variable.inputs.note = variableNodes.pickHandle('note')?.element() as YamiElement;
	Variable.list.saveScroll = Variable.list_saveScroll;
	Variable.list.restoreScroll = Variable.list_restoreScroll;
	Variable.list.cancelSearch = Variable.list_cancelSearch;
	Variable.list.createFolder = Variable.list_createFolder;
	Variable.list.createVariable = Variable.list_createVariable;
	getListConfig(Variable.list).onCreate = Variable.list_onCreate;
	getListConfig(Variable.list).onDelete = Variable.list_onDelete;
	getListConfig(Variable.list).onResume = Variable.list_onResume;
	bindListClipboardMethods({
		module: Variable as Parameters<typeof bindListClipboardMethods>[0]['module'],
		list: Variable.list,
		clipboardKey: 'yami.data.variable'
	});
}

Object.defineProperties(Variable.inputs, {
	sort: {
		get() {
			return RadioProxy.map['variable-sort'];
		},
		enumerable: true,
		configurable: true
	},
	type: {
		get() {
			return RadioProxy.map['variable-type'];
		},
		enumerable: true,
		configurable: true
	},
	boolean: {
		get() {
			return RadioProxy.map['variable-value-boolean'];
		},
		enumerable: true,
		configurable: true
	}
});

Variable.createId = function (this: typeof Variable) {
	return getVariableStore().createId();
};

Variable.register = function (item: unknown) {
	getVariableStore().register(item as VariableItemShape);
};

Variable.unregister = function (item: unknown) {
	getVariableStore().unregister(item as VariableItemShape);
};

Variable.getVariableById = function (this: typeof Variable, id: string) {
	return getVariableStore().getVariableById(id);
};

Variable.saveHistory = function (item: unknown, key: string, value: unknown) {
	getVariableStore().saveHistory(item as VariableItemShape, key, value);
};

Variable.initialize = function () {
	ensureDomBound();
	if (!this.list) return;
	const { list } = this;
	getListConfig(list).removable = true;
	getListConfig(list).renamable = true;
	list.bind(() => getVariableStore().state.data);

	if (this.panel) getVariableStore().state.selected = null;
	textBoxApiOf(this.searcher)?.addCloseButton?.();

	History.processors['variable-list-operation'] = (
		operation: string,
		data: { response: unknown }
	) => {
		const { response } = data;
		list.restore(operation, response);
		if (read(list) === null && getVariableStore().state.selected !== null) {
			this.closePropertyPanel();
		}
		getVariableStore().state.changed = true;
	};
	History.processors['variable-name-change'] = (
		_operation: string,
		data: { item: { name: unknown }; value: unknown }
	) => {
		const { item, value } = data;
		data.value = item.name;
		item.name = value;
		list.updateItemName(item);
		if (getVariableStore().state.selected === (item as VariableItemShape)) {
			write(this.inputs.name, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getVariableStore().state.changed = true;
	};
	History.processors['variable-sort-change'] = (
		_operation: string,
		data: {
			item: { sort: unknown; value: unknown };
			value: { sort: unknown; value: unknown };
		}
	) => {
		const {
			item,
			value: { sort, value }
		} = data;
		data.value.sort = item.sort;
		data.value.value = item.value;
		item.sort = sort;
		item.value = value;
		list.update();
		if (getVariableStore().state.selected === (item as VariableItemShape)) {
			const type = typeof value;
			write(this.inputs.sort, sort);
			write(this.inputs.type, type);
			if (this.inputs[type]) write(this.inputs[type], value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getVariableStore().state.changed = true;
	};
	History.processors['variable-type-change'] = (
		_operation: string,
		data: { item: { value: unknown }; value: unknown }
	) => {
		const { item, value } = data;
		data.value = item.value;
		item.value = value;
		list.update();
		if (getVariableStore().state.selected === (item as VariableItemShape)) {
			const type = typeof value;
			write(this.inputs.type, type);
			if (this.inputs[type]) write(this.inputs[type], value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getVariableStore().state.changed = true;
	};
	History.processors['variable-value-change'] = (
		_operation: string,
		data: { item: { value: unknown }; value: unknown }
	) => {
		const { item, value } = data;
		data.value = item.value;
		item.value = value;
		list.update();
		if (getVariableStore().state.selected === (item as VariableItemShape)) {
			write(this.inputs[typeof value], value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getVariableStore().state.changed = true;
	};
	History.processors['variable-note-change'] = (
		_operation: string,
		data: { item: { note: unknown }; value: unknown }
	) => {
		const { item, value } = data;
		data.value = item.note;
		item.note = value;
		list.update();
		if (getVariableStore().state.selected === (item as VariableItemShape)) {
			write(this.inputs.note, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getVariableStore().state.changed = true;
	};

	on(variableNodes.pickHandle('root'), 'close', this.windowClose!);
	on(variableNodes.pickHandle('root'), 'closed', this.windowClosed!);
	on(list, 'keydown', this.listKeydown!);
	on(list, 'pointerdown', this.listPointerdown!);
	on(list, 'pointerdown', Reference.getPointerdownListener!(list), {
		capture: true
	});
	on(this.inputs.boolean, 'input', this.valueInput!);
	on(this.inputs.number, 'input', this.valueInput!);
	on(this.inputs.string, 'input', this.valueInput!);
	on(this.inputs.string, 'compositionend', this.valueInput!);
	on(this.inputs.note, 'input', this.noteInput!);
	on(this.inputs.note, 'compositionend', this.noteInput!);
	on(this.panel, 'keydown', this.panelKeydown!);
	on(this.searcher, 'input', this.searcherInput!);
	on(this.searcher, 'compositionend', this.searcherInput!);
};

for (const key of variableStateKeys) {
	Object.defineProperty(Variable, key, {
		get: () => getVariableStore().state[key],
		set: (value: unknown) => {
			Reflect.set(getVariableStore().state, key, value);
		},
		configurable: true
	});
}
