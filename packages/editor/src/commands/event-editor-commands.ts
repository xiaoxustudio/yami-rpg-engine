import { EventEditor } from './event-editor.ts';
import { controlApiOfElement } from '@app/utils/control-instance';
import type {
	EventCommands,
	EventEditorEventShape,
	EventEditorShape,
	EventListItem
} from './event-editor.ts';
import { clear, hide, show } from '@app/utils/element-utils.ts';
import { setTreeItemClass } from '@open-yami/ui-kit';
import { getElementWriter, renderDetached } from '@app/utils/dom';
import { h } from 'vue';
import { eventEditorNodes } from '@app/composables/editor-window-nodes';
import type { YamiElement } from '@app/types/element-api';
import { Enum } from '@app/enum/enum-window.ts';
import { Editor } from '@app/services/project/editor.ts';
import { Data } from '@app/data/data-object.ts';
import { clone as deepClone } from '@app/utils/object';
import { ROW_HEIGHT } from '@app/constants/editor.ts';

EventEditor.clearAllEventClasses = function (this: EventEditorShape, ...items: EventListItem[]) {
	for (const item of items) {
		setTreeItemClass(item, 'local-event', false);
		setTreeItemClass(item, 'global-event', false);
		setTreeItemClass(item, 'related-event', false);
	}
};

EventEditor.clearRelatedEventClasses = function (
	this: EventEditorShape,
	...items: EventListItem[]
) {
	for (const item of items) {
		setTreeItemClass(item, 'related-event', false);
	}
};

EventEditor.save = function (this: EventEditorShape, item: EventListItem) {
	const commands = item.commands!;
	commands.history.saveState();
	this.appendCommandsToCaches!(commands);
	const commandsClone = deepClone(commands);
	Object.defineProperty(commandsClone, 'symbol', {
		configurable: true,
		value: commands.symbol
	});
	return {
		type: item.type,
		enabled: item.event.enabled,
		commands: commandsClone
	};
};

EventEditor.isChanged = function (this: EventEditorShape) {
	for (const item of this.data!) {
		if (item.changed) {
			return true;
		}
	}
	return false;
};

EventEditor.getItemById = function (this: EventEditorShape, id: string) {
	const items = this.data!;
	const length = items.length;
	for (let i = 0; i < length; i++) {
		const item = items[i];
		if (item.id === id) {
			return item;
		}
	}
	return undefined;
};

EventEditor.getItemByEvent = function (this: EventEditorShape, event: EventEditorEventShape) {
	const items = this.data!;
	const length = items.length;
	for (let i = 0; i < length; i++) {
		const item = items[i];
		if (item.event === event) {
			return item;
		}
	}
	return undefined;
};

EventEditor.openCommandList = function (this: EventEditorShape, item: EventListItem) {
	this.bindCommandList?.();
	this.fetchCommandBuffer!(item);
	const fieldset = eventEditorNodes.pickHandle('fieldset')?.element() as YamiElement | null;
	const typeEl = eventEditorNodes.pickHandle('type')?.element() as YamiElement | null;
	if (fieldset) show(fieldset);
	if (typeEl) show(typeEl);

	const { commands, filter } = item;

	const typeApi = controlApiOfElement(typeEl) as {
		loadItems?: (items: unknown[]) => void;
		createTooltip?: () => void;
	} | null;
	typeApi?.loadItems?.(
		Enum.getMergedItems!(this.types?.[filter] ?? this.types?.all, filter + '-event')
	);
	typeApi?.createTooltip?.();

	const write = getElementWriter('event');
	// 窗口是懒挂载的：首次打开时控件可能还没建出 api/行，write 会落在「已建元素、未挂 api」的窗口期。
	// 先写一次（后续 open 的常见路径），再在挂载后补写一次（命令列表是命令式渲染，错过 update 就永久空白）。
	const applyCommandList = () => {
		write('commands', commands);
		write('type', item.type);
	};
	// 懒挂载窗口：命令区在 prepare 阶段高度还是 0（窗口尚未显示），第一次 write/update 会渲染 0 行。
	// 立即写一次；布局稳定后跑一遍 windowResize（尺寸 / 行号槽 / resize），再重写一次兜底。
	applyCommandList();
	requestAnimationFrame(applyCommandList);
	setTimeout(() => {
		this.windowResize!({} as never);
		applyCommandList();
	}, 100);
	const { commandList } = this;
	if (commandList) {
		setTimeout(() => {
			(controlApiOfElement(commandList) as { resize?: () => void } | null)?.resize?.();
		}, 0);
	}
};

EventEditor.closeCommandList = function (this: EventEditorShape) {
	clear(this.commandList);
	const fieldset = eventEditorNodes.pickHandle('fieldset')?.element() as YamiElement | null;
	const typeEl = eventEditorNodes.pickHandle('type')?.element() as YamiElement | null;
	if (fieldset) hide(fieldset);
	if (typeEl) hide(typeEl);
};

EventEditor.unpackOpenEvents = function (this: EventEditorShape) {
	const copies: EventListItem[] = [];
	const events = Editor.project!.openEvents!;
	let i = events.length;
	while (--i >= 0) {
		if (Data.events[events[i].id] === undefined) {
			events.splice(i, 1);
		}
	}
	for (const item of events) {
		if ('name' in item) {
			item.name = EventEditor.getGlobalEventName!(item.id);
			EventEditor.list.updateItemName!(item as never);
			copies.push(item as EventListItem);
		} else {
			copies.push(EventEditor.list.createGlobalEventItem!(item.id));
		}
	}
	this.data = copies;
};

EventEditor.packOpenEvents = function (this: EventEditorShape) {
	const copies: EventListItem[] = [];
	for (const item of this.data!) {
		if (item.class === 'global') {
			copies.push(item);
		}
	}
	Editor.project!.openEvents = copies;
};

EventEditor.resizeGutter = function (this: EventEditorShape) {
	const { outerGutter, innerGutter } = this;
	const height = outerGutter.clientHeight;
	if (height !== 0) {
		const length = Math.ceil(height / ROW_HEIGHT) + 1;
		const nodes = innerGutter.childNodes;
		let i = nodes.length;
		if (i !== length) {
			if (i < length) {
				while (i < length) {
					const node = renderDetached(
						h('div', { class: 'box event-commands-line-number' })
					);
					innerGutter.appendChild(node);
					i++;
				}
			} else {
				while (--i >= length) {
					nodes[i].remove();
				}
			}
		}
	}
};

EventEditor.updateGutter = function (this: EventEditorShape) {
	const { commandList } = this;
	const { scrollTop } = commandList;
	const { outerGutter, innerGutter } = EventEditor;
	const start = Math.floor(scrollTop / ROW_HEIGHT) + 1;
	const end = commandList.elements.count + 1;
	const nodes = innerGutter.childNodes;
	const length = nodes.length;
	for (let i = 0; i < length; i++) {
		const node = nodes[i] as HTMLElement;
		const number = start + i;
		if (number < end) {
			node.textContent = number.toString();
		} else {
			node.textContent = '';
		}
	}
	const tolerance = 0.0001;
	outerGutter.scrollTop = (scrollTop + tolerance) % ROW_HEIGHT;
};

EventEditor.appendCommandsToCaches = function (this: EventEditorShape, commands: EventCommands) {
	const { caches } = this;
	if (caches.push(commands) && caches.length > 50) {
		caches.shift();
	}
};

EventEditor.fetchCommandBuffer = function (this: EventEditorShape, item: EventListItem) {
	if (item.commands) return;
	const { event, id } = item;
	const commands = event.commands;
	if (!commands.symbol) {
		Object.defineProperty(commands, 'symbol', {
			configurable: true,
			value: Symbol()
		});
	}

	const symbol = commands.symbol;
	let commandsClone = this.caches.find((target) => {
		return target.symbol === symbol;
	});

	if (!commandsClone) {
		commandsClone = deepClone(commands);
		Object.defineProperties(commandsClone, {
			symbol: {
				configurable: true,
				value: symbol
			},
			eventId: {
				configurable: true,
				value: id
			}
		});
	}

	item.commands = commandsClone;
};

EventEditor.clearCommandBuffers = function (this: EventEditorShape) {
	const { commandList } = this;
	for (const commands of this.caches) {
		commandList.deleteCommandBuffers(commands);
		const { stack } = commands.history;
		const { length } = stack;
		for (let i = 0; i < length; i++) {
			const { commands } = stack[i];
			commandList.deleteCommandBuffers(commands);
		}
	}
};

EventEditor.getGlobalEventName = function (this: EventEditorShape, id: string) {
	return Data.manifest.guidMap[id]?.file.basename ?? '';
};
