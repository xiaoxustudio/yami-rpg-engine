import { treeListHandleOf, getListConfig } from '@open-yami/ui-kit';
import { textBoxApiOf } from '@app/utils/text-box-api';

import { Window } from '@app/tools/window-object.ts';
import { clear, getFocus, hide, on, read, show, write } from '@app/utils/element-utils.ts';
import { getAttributeHandles } from '@app/composables/attribute-handles';
import { ctrl } from '@app/utils/event-accessors';
import { folderGroupOf } from '@app/utils/folder-group';
import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { Shortcuts } from '@app/tools/shortcut-registry.ts';
import { Menu } from '@app/components/menu-list.ts';
import { GameLocal } from '@app/local/local-object.ts';
import { Reference } from '@app/log/related-references.ts';
import { History } from '@app/tools/history.ts';
import { getYamiI18n } from '@app/i18n';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { bindListClipboardMethods } from '@app/tools/list-clipboard-methods.ts';
import { RadioProxy } from '@open-yami/ui-kit';
import { type MenuItem } from '@open-yami/ui-kit';
import { type TreeListElement } from '@app/components/tree-list.ts';
import { GlobalClipboard } from '@app/utils/clipboard';
import { getAttributeStore, attributeStateKeys } from '@app/stores/attribute';
import type { AttributeItemShape } from '@app/stores/attribute';
import type { YamiElement } from '@app/types/element-api';
import type { ControlApi } from '@app/composables/control-refs';
import type { YamiEvent } from '@app/types/editor-event';
import { clone as deepClone } from '@app/utils/object';

export interface AttributeItem {
	id: string;
	class?: string;
	key?: string;
	type?: string;
	name: string;
	enum?: string;
	note?: string;
	expanded?: boolean;
	children?: AttributeItem[];
	element?: YamiElement;
	[k: string]: unknown;
}

interface AttributeTarget {
	input?: (id: string) => void;
}

interface AttributeHistoryData {
	item: AttributeItem;
	value: string;
	settings: Record<string, string>;
	response: unknown;
}

interface AttributeWindowShape {
	list: TreeListElement;
	panel: YamiElement;
	searcher: ControlApi;
	inputs: {
		name: YamiElement | null;
		key: YamiElement | null;
		note: YamiElement | null;
		enum: YamiElement | null;
		enumBox: YamiElement | null;
		type: YamiElement | null;
	};
	initialize: (this: typeof Attribute) => void;
	open: (this: typeof Attribute, target?: AttributeTarget, mode?: string) => void;
	undo: (this: typeof Attribute) => void;
	redo: (this: typeof Attribute) => void;
	createId: (this: typeof Attribute) => string;
	register: (this: typeof Attribute, item: AttributeItem) => void;
	unregister: (this: typeof Attribute, item: AttributeItem) => void;
	getItemById: (this: typeof Attribute, id: string) => AttributeItem | undefined;
	setFolderGroup: (this: typeof Attribute, folder: AttributeItem, newGroup: string) => void;
	getGroup: (this: typeof Attribute, groupKey: string) => unknown;
	getAttribute: (this: typeof Attribute, attrId: string) => AttributeItem | undefined;
	getGroupAttribute: (
		this: typeof Attribute,
		groupKey: string,
		attrId: string
	) => AttributeItem | undefined;
	getDefAttributeId: (this: typeof Attribute, groupKey: string, type?: string) => string;
	getAttributeItems: (
		this: typeof Attribute,
		groupKey: string,
		attrType?: string,
		allowNone?: boolean
	) => Array<{ value: string }>;
	openPropertyPanel: (this: typeof Attribute, attribute: AttributeItem) => void;
	closePropertyPanel: (this: typeof Attribute) => void;
	unpackAttribute: (this: typeof Attribute) => void;
	packAttribute: (this: typeof Attribute) => void;
	saveHistory: (this: typeof Attribute, item: AttributeItem, key: string, value?: string) => void;
	idMap: Record<string, boolean>;
	windowClose: (this: typeof Attribute, event: YamiEvent) => void;
	windowClosed: (this: typeof Attribute, event: YamiEvent) => void;
	keydown: (event: YamiEvent) => void;
	listKeydown: (this: TreeListElement, event: KeyboardEvent) => void;
	listPointerdown: (this: TreeListElement, event: PointerEvent) => void;
	listDoubleclick: (event: MouseEvent) => void;
	listSelect: (event: YamiEvent) => void;
	listRecord: (event: YamiEvent) => void;
	listOpen: (event: MouseEvent) => void;
	listPopup: (
		this: typeof Attribute,
		event: YamiEvent & { clientX: number; clientY: number }
	) => void;
	nameInput: (event: InputEvent & { target: HTMLInputElement }) => void;
	keyInput: (event: InputEvent & { target: HTMLInputElement }) => void;
	typeWrite: (event: YamiEvent) => void;
	typeInput: (event: YamiEvent) => void;
	enumInput: (event: YamiEvent) => void;
	noteInput: (this: HTMLElement, event: InputEvent) => void;
	panelKeydown: (event: KeyboardEvent) => void;
	searcherInput: (this: YamiElement, event: InputEvent) => void;
	confirm: (this: typeof Attribute, event?: Event) => void;
	apply: (this: typeof Attribute, event?: Event) => void;
	list_saveScroll: (this: TreeListElement) => void;
	list_restoreScroll: (this: TreeListElement) => void;
	list_cancelSearch: (this: TreeListElement) => void;
	list_createFolder: (this: typeof Attribute) => AttributeItem;
	list_createAttribute: (this: typeof Attribute) => AttributeItem;
	list_parseName: (this: typeof Attribute, item: AttributeItem) => string;
	list_onCreate: (this: typeof Attribute, item: AttributeItem) => void;
	list_onDelete: (this: typeof Attribute, item: AttributeItem) => void;
	list_onResume: (this: typeof Attribute, item: AttributeItem) => void;
	[k: string]: unknown;
}

const attribute = {
	inputs: {
		name: null,
		key: null,
		note: null,
		enum: null,
		enumBox: null,
		type: null
	}
} satisfies Partial<Omit<AttributeWindowShape, 'idMap'>> as Omit<AttributeWindowShape, 'idMap'>;

export const Attribute = attribute as AttributeWindowShape;

function ensureDomBound() {
	if (Attribute.list) return;
	const handles = getAttributeHandles();
	if (!handles) return;
	const list = handles.list;
	const api = treeListHandleOf(list) as TreeListElement | null;
	if (!api) return;
	// 方法面补挂在**句柄**上：元素只做 DOM 与 list-config 的 key（补挂到元素上，
	// `Attribute.list.restoreScroll` 之类的调用点拿到的就是 undefined）
	Attribute.list = api;
	Attribute.panel = handles.panel;
	hide(Attribute.panel);
	Attribute.searcher = handles.searcher;
	Attribute.inputs.name = handles.name;
	Attribute.inputs.key = handles.key;
	Attribute.inputs.note = handles.note;
	Attribute.inputs.enum = handles.enum;
	Attribute.inputs.enumBox = handles.enumBox;
	api.saveScroll = Attribute.list_saveScroll;
	api.restoreScroll = Attribute.list_restoreScroll;
	api.cancelSearch = Attribute.list_cancelSearch;
	api.createFolder = Attribute.list_createFolder;
	api.createAttribute = Attribute.list_createAttribute;
	api.parseName = Attribute.list_parseName;
	getListConfig(list).onCreate = Attribute.list_onCreate as (item: unknown) => void;
	getListConfig(list).onDelete = Attribute.list_onDelete as (item: unknown) => void;
	getListConfig(list).onResume = Attribute.list_onResume as (item: unknown) => void;
	bindListClipboardMethods({
		module: Attribute as Parameters<typeof bindListClipboardMethods>[0]['module'],
		list: Attribute.list,
		clipboardKey: 'yami.data.attribute'
	});
}

Object.defineProperty(Attribute.inputs, 'type', {
	get() {
		return RadioProxy.map['attribute-type'];
	},
	enumerable: true,
	configurable: true
});

Attribute.initialize = function (this: typeof Attribute) {
	ensureDomBound();
	if (!Attribute.list) return;
	const { list } = this;
	getListConfig(list).removable = true;
	getListConfig(list).renamable = true;
	list.bind(() => getAttributeStore().state.data);

	if (this.panel) getAttributeStore().state.selected = null;

	textBoxApiOf(this.searcher)?.addCloseButton?.();

	History.processors['attribute-list-operation'] = (
		operation: string,
		data: AttributeHistoryData
	) => {
		const { response } = data;
		list.restore(operation, response);
		if (read(list) === null && getAttributeStore().state.selected !== null) {
			this.closePropertyPanel();
		}
		getAttributeStore().state.changed = true;
	};
	History.processors['attribute-settings-change'] = (
		_operation: string,
		data: AttributeHistoryData
	) => {
		const { settings } = data;
		data.settings = getAttributeStore().state.settings!;
		getAttributeStore().state.settings = settings;
		list.update();
		getAttributeStore().state.changed = true;
	};
	History.processors['attribute-name-change'] = (
		_operation: string,
		data: AttributeHistoryData
	) => {
		const { item, value } = data;
		data.value = item.name;
		item.name = value;
		list.updateItemName(item);
		if (getAttributeStore().state.selected === item) {
			write(this.inputs.name, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getAttributeStore().state.changed = true;
	};
	History.processors['attribute-key-change'] = (
		_operation: string,
		data: AttributeHistoryData
	) => {
		const { item, value } = data;
		data.value = item.key!;
		item.key = value;
		list.update();
		if (getAttributeStore().state.selected === item) {
			write(this.inputs.key, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getAttributeStore().state.changed = true;
	};
	History.processors['attribute-type-change'] = (
		_operation: string,
		data: AttributeHistoryData
	) => {
		const { item, value } = data;
		data.value = item.type!;
		item.type = value;
		list.update();
		if (getAttributeStore().state.selected === item) {
			write(this.inputs.type, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getAttributeStore().state.changed = true;
	};
	History.processors['attribute-enum-change'] = (
		_operation: string,
		data: AttributeHistoryData
	) => {
		const { item, value } = data;
		data.value = item.enum!;
		item.enum = value;
		if (getAttributeStore().state.selected === item) {
			write(this.inputs.enum, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getAttributeStore().state.changed = true;
	};
	History.processors['attribute-note-change'] = (
		_operation: string,
		data: AttributeHistoryData
	) => {
		const { item, value } = data;
		data.value = item.note!;
		item.note = value;
		list.update();
		if (getAttributeStore().state.selected === item) {
			write(this.inputs.note, value);
		} else {
			list.select(item);
			list.expandToSelection();
			list.scrollToSelection();
		}
		getAttributeStore().state.changed = true;
	};

	const handles = getAttributeHandles();
	if (handles) {
		on(handles.root, 'close', this.windowClose);
		on(handles.root, 'closed', this.windowClosed);
	}
	on(list, 'keydown', this.listKeydown);
	on(list, 'pointerdown', this.listPointerdown);
	on(list, 'pointerdown', Reference.getPointerdownListener!(list), {
		capture: true
	});
	on(list, 'doubleclick', this.listDoubleclick, { capture: true });
	on(this.inputs.enum, 'input', this.enumInput);
	on(this.inputs.note, 'input', this.noteInput);
	on(this.inputs.note, 'compositionend', this.noteInput);
	on(this.panel, 'keydown', this.panelKeydown);
	on(this.searcher, 'input', this.searcherInput);
	on(this.searcher, 'compositionend', this.searcherInput);
};

Attribute.open = function (
	this: typeof Attribute,
	target: AttributeTarget | null | undefined = null,
	mode: string | null | undefined = 'normal'
) {
	const store = getAttributeStore();
	store.open(
		target as { input?: (id: string) => void; [k: string]: unknown } | null,
		mode as string | null
	);
	this.unpackAttribute();
	Window.open!('attribute');

	const list = this.list;
	const item = !target ? undefined : this.getItemById(read(target));
	if (item) {
		list.initialize();
		list.select(item);
		list.expandToSelection(false);
		list.update();
		list.restoreScroll();
		list.scrollToSelection('middle');
	} else {
		list.update();
		list.restoreScroll();
		if (target instanceof Object) {
			list.select(list.data?.[0]);
		}
	}

	getFocus(list);

	window.addEventListener('keydown', this.keydown as EventListener);
	window.addEventListener('keydown', Reference.getKeydownListener!(list, 'attribute'));
};

Attribute.undo = function (this: typeof Attribute) {
	getAttributeStore().undo();
};

Attribute.redo = function (this: typeof Attribute) {
	getAttributeStore().redo();
};

Attribute.createId = function (this: typeof Attribute) {
	return getAttributeStore().createId();
};

Attribute.register = function (this: typeof Attribute, item: AttributeItem) {
	getAttributeStore().register(item as AttributeItemShape);
};

Attribute.unregister = function (this: typeof Attribute, item: AttributeItem) {
	getAttributeStore().unregister(item as AttributeItemShape);
};

Attribute.getItemById = function (this: typeof Attribute, id: string) {
	return getAttributeStore().getItemById(id) as AttributeItem | undefined;
};

Attribute.setFolderGroup = function (
	this: typeof Attribute,
	folder: AttributeItem,
	newGroup: string
) {
	const settings = getAttributeStore().state.settings!;
	const oldGroup = folderGroupOf(settings, folder.id);
	if (oldGroup !== newGroup) {
		const copy = deepClone(settings);
		if (oldGroup) settings[oldGroup] = '';
		if (newGroup) settings[newGroup] = folder.id;
		(getAttributeStore().state.history as History).save({
			type: 'attribute-settings-change',
			settings: copy
		});
		this.list.update();
		getAttributeStore().state.changed = true;
	}
};

Attribute.getGroup = function (this: typeof Attribute, groupKey: string) {
	return Data.attribute.context.getGroup(groupKey);
};

Attribute.getAttribute = function (this: typeof Attribute, attrId: string) {
	return Data.attribute.context.getAttribute(attrId);
};

Attribute.getGroupAttribute = function (this: typeof Attribute, groupKey: string, attrId: string) {
	return Data.attribute.context.getGroupAttribute(groupKey, attrId);
};

Attribute.getDefAttributeId = function (this: typeof Attribute, groupKey: string, type?: string) {
	return Data.attribute.context.getDefAttributeId(groupKey, type);
};

Attribute.getAttributeItems = function (
	this: typeof Attribute,
	groupKey: string,
	attrType?: string,
	allowNone?: boolean
) {
	return Data.attribute.context.getAttributeItems(groupKey, attrType!, allowNone!);
};

Attribute.openPropertyPanel = function (this: typeof Attribute, attribute: AttributeItem) {
	const panel = this.panel;
	if (getAttributeStore().state.selected !== attribute) {
		getAttributeStore().state.selected = attribute as AttributeItemShape;
		show(panel);
		const { inputs } = this;
		write(inputs.name, attribute.name);
		write(inputs.key, attribute.key);
		write(inputs.type, attribute.type);
		write(inputs.enum, attribute.enum);
		write(inputs.note, attribute.note);
	}
};

Attribute.closePropertyPanel = function (this: typeof Attribute) {
	const panel = this.panel;
	if (getAttributeStore().state.selected) {
		getAttributeStore().state.selected = null;
		hide(panel);
	}
};

Attribute.unpackAttribute = (function IIFE() {
	class ReferencedFolder {
		data: AttributeItem;
		class: string;
		id: string;
		name: string;
		children: AttributeItem[];
		constructor(item: AttributeItem) {
			this.data = item;
			this.class = item.class!;
			this.id = item.id;
			this.name = item.name;
			this.children = clone(item.children);
		}

		get expanded() {
			return this.data.expanded;
		}

		set expanded(value: boolean | undefined) {
			this.data.expanded = value;
			File.planToSave!(Data.manifest.project.attribute);
		}
	}
	const clone = (items: AttributeItem[] | null | undefined): AttributeItem[] => {
		const length = items!.length;
		const copies = Array.from<AttributeItem | ReferencedFolder>({ length: length });
		for (let i = 0; i < length; i++) {
			const item = items![i];
			getAttributeStore().state.idMap![item.id] = true;
			if (item.class !== 'folder') {
				copies[i] = deepClone(item);
			} else {
				copies[i] = new ReferencedFolder(item);
			}
		}
		return copies as AttributeItem[];
	};
	return function (this: typeof Attribute) {
		getAttributeStore().state.idMap = {};
		getAttributeStore().state.data = clone(Data.attribute.keys) as AttributeItemShape[];
		getAttributeStore().state.settings = deepClone(Data.attribute.settings);
		if (!getAttributeStore().state.settingKeys) {
			getAttributeStore().state.settingKeys = Object.keys(
				getAttributeStore().state.settings!
			);
		}
	};
})();

Attribute.packAttribute = (function IIFE() {
	const clone = (items: AttributeItem[] | null | undefined): AttributeItem[] => {
		const length = items!.length;
		const copies = Array.from<AttributeItem>({ length: length });
		for (let i = 0; i < length; i++) {
			const item = items![i];
			if (item.class !== 'folder') {
				const copy = deepClone(item);
				if (copy.enum !== '' && copy.type !== 'enum') {
					copy.enum = '';
				}
				copies[i] = copy;
			} else {
				copies[i] = {
					class: item.class,
					id: item.id,
					name: item.name,
					expanded: item.expanded,
					children: clone(item.children)
				};
			}
		}
		return copies;
	};
	return function (this: typeof Attribute) {
		Data.attribute.keys = clone(getAttributeStore().state.data as AttributeItem[] | null);
		Data.attribute.settings = deepClone(getAttributeStore().state.settings);
		Data.createAttributeContext();
	};
})();

Attribute.saveHistory = function (
	this: typeof Attribute,
	item: AttributeItem,
	key: string,
	value?: string
) {
	getAttributeStore().saveHistory(item as AttributeItemShape, key, value);
};

Attribute.windowClose = function (this: typeof Attribute, event: YamiEvent) {
	this.list.saveScroll();
	if (getAttributeStore().state.changed) {
		event.preventDefault();
		const get = (key: string) => t('confirmation.' + key);
		Window.confirm!(
			{
				message: get('closeUnsavedAttributes')
			},
			[
				{
					label: get('yes'),
					click: () => {
						getAttributeStore().state.changed = false;
						Window.close!('attribute');
					}
				},
				{
					label: get('no')
				}
			]
		);
	}
}.bind(Attribute);

Attribute.windowClosed = function (this: typeof Attribute, _event: YamiEvent) {
	getAttributeStore().close();
	write(this.searcher, '');
	if (this.list?.clear) this.list.clear();
	else clear(this.list?.element ?? null);
	this.closePropertyPanel();
	window.removeEventListener('keydown', this.keydown as EventListener);
	window.removeEventListener('keydown', Reference.getKeydownListener!(this.list!.element));
}.bind(Attribute);

Attribute.keydown = Shortcuts.createUndoRedo(Attribute);

Attribute.listKeydown = function (this: TreeListElement, event: KeyboardEvent) {
	const item = read(this);
	if (event.ctrlKey || event.metaKey) {
		switch (event.code) {
			case 'KeyC':
				this.copy(item);
				break;
			case 'KeyV':
				this.paste();
				break;
		}
	} else if (event.altKey) {
		return;
	} else {
		switch (event.code) {
			case 'Insert':
				this.addNodeTo(this.createAttribute(), item);
				break;
			case 'Delete':
				this.delete(item);
				break;
			case 'Backspace':
				this.cancelSearch();
				break;
		}
	}
};

Attribute.listPointerdown = function (this: TreeListElement, event: PointerEvent) {
	switch (event.button) {
		case 0:
			if (event.target === this) {
				this.unselect();
				Attribute.closePropertyPanel();
			}
			break;
		case 3:
			this.cancelSearch();
			break;
	}
};

Attribute.listDoubleclick = function (event: MouseEvent) {
	switch (getAttributeStore().state.mode) {
		case 'group':
			if (read(Attribute.list)?.class === 'folder') {
				getFocus(getAttributeStore().state.target);
				event.stopPropagation();
				Attribute.confirm();
			}
			break;
		case 'attribute':
			if (read(Attribute.list)?.key !== undefined) {
				getFocus(getAttributeStore().state.target);
				event.stopPropagation();
				Attribute.confirm();
			}
			break;
	}
};

Attribute.listSelect = function (event: YamiEvent) {
	const item = event.value;
	return item.class !== 'folder'
		? Attribute.openPropertyPanel(item)
		: Attribute.closePropertyPanel();
};

Attribute.listRecord = function (event: YamiEvent) {
	getAttributeStore().state.changed = true;
	const response = event.value;
	switch (response.type) {
		case 'rename': {
			const { item, oldValue, newValue } = response;
			if (getAttributeStore().state.selected === item) {
				write(Attribute.inputs.name, newValue);
				Attribute.saveHistory(item, 'name', oldValue);
				break;
			}
		}
		default:
			(getAttributeStore().state.history as History).save({
				type: 'attribute-list-operation',
				response: response
			});
			break;
	}
};

Attribute.listOpen = function (event: MouseEvent) {
	Attribute.listDoubleclick(event);
};

Attribute.listPopup = function (event: YamiEvent & { clientX: number; clientY: number }) {
	const list = Attribute.list!;
	const item = event.value;
	const selected = !!item;
	const copyable = selected && item.class !== 'folder';
	const pastable = GlobalClipboard.has('yami.data.attribute');
	const undoable = (getAttributeStore().state.history as History).canUndo();
	const redoable = (getAttributeStore().state.history as History).canRedo();
	const get = (key: string) => t('menuAttributeList.' + key);
	const items: MenuItem[] = [
		{
			label: get('create'),
			submenu: [
				{
					label: get('create.folder'),
					click: () => {
						list.addNodeTo(list.createFolder(), item);
					}
				},
				{
					label: get('create.attribute'),
					accelerator: 'Insert',
					click: () => {
						list.addNodeTo(list.createAttribute(), item);
					}
				}
			]
		},
		{
			label: get('copy'),
			accelerator: ctrl('C'),
			enabled: copyable,
			click: () => {
				list.copy(item);
			}
		},
		{
			label: get('paste'),
			accelerator: ctrl('V'),
			enabled: pastable,
			click: () => {
				list.paste(item);
			}
		},
		{
			label: get('delete'),
			accelerator: 'Delete',
			enabled: selected,
			click: () => {
				list.delete(item);
			}
		},
		{
			label: get('rename'),
			accelerator: 'F2',
			enabled: selected,
			click: () => {
				list.rename(item);
			}
		},
		{
			label: get('undo'),
			accelerator: ctrl('Z'),
			enabled: undoable,
			click: () => {
				Attribute.undo();
			}
		},
		{
			label: get('redo'),
			accelerator: ctrl('Y'),
			enabled: redoable,
			click: () => {
				Attribute.redo();
			}
		}
	];
	if (selected) {
		items.unshift({
			label: `ID: ${item.id}`,
			style: 'id',
			click: () => {
				GlobalClipboard.writeText(item.id);
			}
		});
	}
	if (selected) {
		items.push({
			label: get('find-references'),
			accelerator: 'Alt+LB',
			click: () => {
				Reference.openRelated!(item.id);
			}
		});
	}
	if (selected && item.class === 'folder') {
		const group = folderGroupOf(getAttributeStore().state.settings, item.id);
		const submenu = [
			{
				label: get('set-as.none'),
				checked: group === '',
				click: () => {
					Attribute.setFolderGroup(item, '');
				}
			}
		];
		for (const groupKey of getAttributeStore().state.settingKeys ?? []) {
			submenu.push({
				label: get('set-as.' + groupKey),
				checked: group === groupKey,
				click: () => {
					Attribute.setFolderGroup(item, groupKey);
				}
			});
		}
		items.push({
			label: get('set-as'),
			submenu: submenu
		});
	}
	Menu.popup(
		{
			x: event.clientX,
			y: event.clientY
		},
		items
	);
};

Attribute.nameInput = function (event: InputEvent & { target: HTMLInputElement }) {
	const item = getAttributeStore().state.selected as AttributeItem;
	if (item.class !== 'folder') {
		Attribute.saveHistory(item, 'name', item.name);
		item.name = event.target.value;
		Attribute.list!.updateItemName(item);
		getAttributeStore().state.changed = true;
	}
};

Attribute.keyInput = function (event: InputEvent & { target: HTMLInputElement }) {
	const item = getAttributeStore().state.selected as AttributeItem;
	if (item.class !== 'folder') {
		Attribute.saveHistory(item, 'key', item.key);
		item.key = event.target.value;
		Attribute.list!.update();
		getAttributeStore().state.changed = true;
	}
};

Attribute.typeWrite = function (event: YamiEvent) {
	const { style } = Attribute.inputs.enumBox!;
	switch (event.value) {
		case 'enum':
			style.visibility = 'visible';
			break;
		case 'boolean':
		case 'number':
		case 'string':
		case 'object':
			style.visibility = 'hidden';
			break;
	}
};

Attribute.typeInput = function (event: YamiEvent) {
	const item = getAttributeStore().state.selected as AttributeItem;
	if (item === null) return;
	Attribute.saveHistory(item, 'type', item.type);
	item.type = event.value;
	Attribute.list!.update();
	getAttributeStore().state.changed = true;
};

Attribute.enumInput = function (event: YamiEvent) {
	const item = getAttributeStore().state.selected as AttributeItem;
	Attribute.saveHistory(item, 'enum', item.enum);
	item.enum = event.value;
	getAttributeStore().state.changed = true;
};

Attribute.noteInput = function (this: HTMLElement, event: InputEvent) {
	if (event.inputType !== 'insertCompositionText') {
		const item = getAttributeStore().state.selected as AttributeItem;
		Attribute.saveHistory(item, 'note', item.note);
		item.note = read(this);
		Attribute.list!.update();
		getAttributeStore().state.changed = true;
	}
};

Attribute.panelKeydown = function (event: KeyboardEvent) {
	switch ((event.target as HTMLElement).tagName) {
		case 'INPUT':
		case 'TEXTAREA':
			if (event.ctrlKey || event.metaKey) {
				switch (event.code) {
					case 'Enter':
					case 'NumpadEnter':
						break;
					default:
						event.stopPropagation();
						break;
				}
			}
			break;
	}
};

Attribute.searcherInput = function (this: YamiElement, event: InputEvent) {
	if (event.inputType === 'insertCompositionText') {
		return;
	}
	const text = (this.input as { value: string }).value;
	Attribute.list!.searchNodesDebounced(text);
};

Attribute.confirm = function (this: typeof Attribute, _event?: Event) {
	switch (getAttributeStore().state.mode) {
		case 'normal':
			this.apply();
			break;
		case 'group': {
			const item = read(this.list);
			if (item && item.class !== 'folder') {
				return getFocus(this.list);
			}
			this.apply();
			getAttributeStore().state.target?.input?.(item ? item.id : '');
			break;
		}
		case 'attribute': {
			const item = read(this.list);
			if (item && item.class === 'folder') {
				return getFocus(this.list);
			}
			this.apply();
			getAttributeStore().state.target?.input?.(item ? item.id : '');
			break;
		}
	}
	Window.close!('attribute');
}.bind(Attribute);

Attribute.apply = function (this: typeof Attribute, _event?: Event) {
	if (getAttributeStore().state.changed) {
		getAttributeStore().state.changed = false;

		this.packAttribute();
		File.planToSave!(Data.manifest.project.attribute);
	}
}.bind(Attribute);

Attribute.list_saveScroll = function (this: TreeListElement) {
	const { attribute } = Data;
	if (attribute.scrollTop === undefined) {
		Object.defineProperty(attribute, 'scrollTop', {
			writable: true,
			value: 0
		});
	}
	attribute.scrollTop = this.scrollTop;
};

Attribute.list_restoreScroll = function (this: TreeListElement) {
	this.scrollTop = Data.attribute.scrollTop ?? 0;
};

Attribute.list_cancelSearch = function (this: TreeListElement) {
	if (this.display === 'search') {
		const active = document.activeElement;
		textBoxApiOf(Attribute.searcher)?.deleteInputContent?.();
		this.expandToSelection();
		this.scrollToSelection();
		(active as HTMLElement | null)?.focus();
	}
};

Attribute.list_createFolder = function () {
	return {
		class: 'folder',
		id: Attribute.createId(),
		name: 'New Folder',
		expanded: false,
		children: []
	};
};

Attribute.list_createAttribute = function () {
	return {
		id: Attribute.createId(),
		key: '',
		type: 'number',
		name: 'Attribute',
		enum: '',
		note: ''
	};
};

Attribute.list_parseName = function (item: AttributeItem) {
	return GameLocal.replace(item.name);
};

Attribute.list_onCreate = function (item: AttributeItem) {
	Attribute.register(item);
};

Attribute.list_onDelete = function (item: AttributeItem) {
	Attribute.unregister(item);
};

Attribute.list_onResume = function (item: AttributeItem) {
	Attribute.register(item);
};

for (const key of attributeStateKeys) {
	Object.defineProperty(Attribute, key, {
		get: () => getAttributeStore().state[key],
		set: (value: unknown) => {
			Reflect.set(getAttributeStore().state, key, value);
		},
		configurable: true
	});
}
