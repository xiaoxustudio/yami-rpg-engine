import { getListConfig, elementDataOf } from '@yami/ui-kit';
import { textBoxApiOf } from '@app/utils/text-box-api';
import { UI } from './ui-singleton.ts';
import type { UIShape, UINodeShape, UIPointerEvent } from './ui-singleton.ts';
import { UIEngine } from './ui-engine.ts';
import type { MenuItem } from '@yami/ui-kit';
import type { GlobalClipboardHost } from '@app/utils/clipboard';
import { GlobalClipboard } from '@app/utils/clipboard';
import { getYamiI18n } from '@app/i18n';
import { objectDragRef, writeObjectDrag } from '@app/services/ai/object-drag.ts';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { ctrl } from '@app/utils/event-accessors';
import { dispatchChangeEvent, rect, write } from '@app/utils/element-utils.ts';
import { Inspector } from '@app/inspector/inspector.ts';
import { headNavOf, lastNavItemOf } from '@app/engine/layout/layout.ts';
import { Menu } from '@app/components/menu-list.ts';
import type { UIListNodeShape } from './ui-singleton.ts';
import { Reference } from '@app/log/related-references.ts';
import type { YamiMouseEvent } from '@app/types/editor-event';

/**
 * 搜索框的 input 处理器。
 *
 * 注册 ⇒ 触发时 `this` 是**搜索框元素**，不是 UI 单例。
 */
const searcherInput = function (this: UIShape['searcher'], event: InputEvent) {
	if (event.inputType !== 'insertCompositionText') {
		const text = this.input!.value;
		UI.list.searchNodesDebounced(text);
	}
};

const listKeydown = function (event: KeyboardEvent): void {
	const list = UI.list;
	if (!list?.data) {
		return;
	}
	const item = list.read?.();
	if (event.ctrlKey || event.metaKey) {
		switch (event.code) {
			case 'KeyX':
				if (item) {
					list.copy!(item);
					list.delete!(item);
				}
				break;
			case 'KeyC':
				list.copy!(item);
				break;
			case 'KeyV':
				list.paste!(null);
				break;
			case 'KeyD':
				list.duplicate!(item);
				break;
		}
	} else {
		switch (event.code) {
			case 'Slash':
				list.toggle!(item);
				break;
			case 'Delete':
				list.delete!(item);
				break;
			case 'Backspace':
				list.cancelSearch!();
				break;
			case 'Escape':
				UI.setTarget!(null);
				break;
		}
	}
};

/**
 * 列表上的 pointerdown 处理器。
 *
 * `ui-initialize.ts` 用 `on(list, 'pointerdown', …)` 注册 ⇒ `this` 是**列表元素**，
 * 而 `cancelSearch` 是句柄上的补挂方法：一律从 `UI.list` 取，不依赖 `this`。
 */
const listPointerdown = function (event: PointerEvent): void {
	switch (event.button) {
		case 3:
			UI.list.cancelSearch!();
			break;
	}
};

const listSelect = function (this: UIShape, event: YamiMouseEvent) {
	UI.setTarget!(event.value);
};

const listRecord = function (this: UIShape, event: YamiMouseEvent) {
	const response = event.value;
	switch (response.type) {
		case 'rename':
			UI.listRename!(response);
			break;
		case 'create':
			UI.history!.save({
				type: 'ui-object-create',
				response: response
			});
			break;
		case 'delete':
			UI.history!.save({
				type: 'ui-object-delete',
				response: response
			});
			break;
		case 'remove':
			UI.history!.save({
				type: 'ui-object-remove',
				response: response
			});
			break;
	}
};

const listPopup = function (this: UIShape, event: YamiMouseEvent) {
	const list = UI.list;
	const item = event.value;
	const menuItems: MenuItem[] = [];
	const get = (key: string) => t('menuUIList.' + key);
	const selected = !!item;
	const copyable = selected;
	const pastable = (GlobalClipboard as GlobalClipboardHost).has('yami.ui.object');
	const deletable = selected;
	const renamable = selected;
	menuItems.push({
		label: get('create'),
		submenu: [
			{
				label: get('create.image'),
				click: () => {
					list.addNodeTo(Inspector.uiImage.create(), item);
				}
			},
			{
				label: get('create.text'),
				click: () => {
					list.addNodeTo(Inspector.uiText.create(), item);
				}
			},
			{
				label: get('create.textBox'),
				click: () => {
					list.addNodeTo(Inspector.uiTextBox.create(), item);
				}
			},
			{
				label: get('create.dialogBox'),
				click: () => {
					list.addNodeTo(Inspector.uiDialogBox.create(), item);
				}
			},
			{
				label: get('create.progressBar'),
				click: () => {
					list.addNodeTo(Inspector.uiProgressBar.create(), item);
				}
			},
			{
				label: get('create.button'),
				click: () => {
					list.addNodeTo(Inspector.uiButton.create(), item);
				}
			},
			{
				label: get('create.animation'),
				click: () => {
					list.addNodeTo(Inspector.uiAnimation.create!(), item);
				}
			},
			{
				label: get('create.video'),
				click: () => {
					list.addNodeTo(Inspector.uiVideo.create(), item);
				}
			},
			{
				label: get('create.window'),
				click: () => {
					list.addNodeTo(Inspector.uiWindow.create!(), item);
				}
			},
			{
				label: get('create.container'),
				click: () => {
					list.addNodeTo(Inspector.uiContainer.create(), item);
				}
			},
			{
				label: get('create.reference'),
				click: () => {
					list.addNodeTo(Inspector.uiReference.create!(), item);
				}
			},
			{
				label: get('create.shortcut'),
				enabled: selected && item.class !== 'reference',
				click: () => {
					UI.createShortcut!(item);
				}
			},
			UI.createPrefabItem!(item)
		]
	});
	if (selected) {
		menuItems.push(
			{
				label: get('reveal'),
				accelerator: 'Enter',
				click: () => {
					UI.revealTarget!();
				}
			},
			{
				label: get('toggle'),
				accelerator: '/',
				click: () => {
					list.toggle(item);
				}
			}
		);
	}
	menuItems.push(
		{
			type: 'separator'
		},
		{
			label: get('cut'),
			accelerator: ctrl('X'),
			enabled: copyable,
			click: () => {
				list.copy(item);
				list.delete(item);
			}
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
			label: get('duplicate'),
			accelerator: ctrl('D'),
			enabled: copyable,
			click: () => {
				list.duplicate(item);
			}
		},
		{
			label: get('delete'),
			accelerator: 'Delete',
			enabled: deletable,
			click: () => {
				list.delete(item);
			}
		},
		{
			label: get('rename'),
			accelerator: 'F2',
			enabled: renamable,
			click: () => {
				list.rename(item);
			}
		},
		{
			label: get('copy-id'),
			enabled: selected,
			click: () => {
				GlobalClipboard.writeText(item.presetId);
			}
		}
	);
	if (copyable) {
		menuItems.push({
			label: get('find-references'),
			accelerator: 'Alt+LB',
			enabled: copyable,
			click: () => {
				Reference.openRelated!(item.presetId);
			}
		});
	}
	if (selected) {
		if (!UI.hasPrefab!(item)) {
			menuItems.push({
				label: get('set-as-prefab'),
				enabled: item.class !== 'reference',
				click: () => {
					UI.setAsPrefab!(item);
				}
			});
		} else {
			menuItems.push({
				label: get('unset-as-prefab'),
				enabled: item.class !== 'reference',
				click: () => {
					UI.unsetAsPrefab!(item);
				}
			});
		}
	}
	Menu.popup!(
		{
			x: event.clientX,
			y: event.clientY
		},
		menuItems
	);
};

const listOpen = function (this: UIShape, _event: YamiMouseEvent) {
	UI.revealTarget!();
};

const listRename = function (
	this: UIShape,
	response: { item: UINodeShape; oldValue: string; newValue: string }
) {
	const editor = Inspector.uiElement;
	const target = response.item;
	const input = editor.nameBox;
	const { oldValue, newValue } = response;
	write(input, newValue);
	UI.history!.save({
		type: 'inspector-change',
		editor: editor,
		target: target,
		changes: [
			{
				input,
				oldValue,
				newValue
			}
		]
	});
};

const listChange = function (this: UIShape, _event: YamiMouseEvent) {
	UI.planToSave!();
};

const listPageResize = function (this: UIShape, _event: YamiMouseEvent) {
	UI.list.updateHead();
	UI.list.resize();
};

UI.marquee.resize = function (this: HTMLElement & { pointerevent?: UIPointerEvent | null }) {
	if (this.pointerevent) {
		UI.marqueePointermove!(this.pointerevent!);
	}
};

export function bindUiListMembers(list: UIListNodeShape): void {
	list.copy = function (this: UIListNodeShape, item: UINodeShape) {
		if (item) {
			(GlobalClipboard as GlobalClipboardHost).write('yami.ui.object', item);
		}
	};

	list.paste = function (
		this: UIListNodeShape,
		dItem: UINodeShape | null,
		callback?: (data: unknown) => void
	) {
		const copy = (GlobalClipboard as GlobalClipboardHost).read('yami.ui.object');
		if (copy && this.data) {
			callback?.(copy);
			this.addNodeTo!(copy, dItem);
			UIEngine.requestRendering!.call(UI);
		}
	};

	list.delete = function (this: UIListNodeShape, item: UINodeShape) {
		if (item) {
			this.deleteNode!(item);
			UIEngine.requestRendering!.call(UI);
		}
	};

	list.toggle = function (this: UIListNodeShape, item: UINodeShape) {
		if (item) {
			UI.history!.save({
				type: 'ui-object-toggle',
				item: item,
				oldValue: item.enabled,
				newValue: !item.enabled
			});
			item.enabled = !item.enabled;
			this.update();
			dispatchChangeEvent(this);
		}
	};

	list.cancelSearch = function (this: UIListNodeShape) {
		if (this.display === 'search') {
			const active = document.activeElement;
			textBoxApiOf(UI.searcher)?.deleteInputContent();
			this.expandToSelection!();
			this.scrollToSelection!();
			(active as HTMLElement | null)?.focus();
		}
	};

	list.updateHead = function (this: UIListNodeShape) {
		const { page, head } = elementDataOf<{ page: HTMLElement; head: HTMLElement }>(
			this.element
		);
		if (!page || !head) return;
		const pageRect = rect(page);
		if (pageRect.width === 0) return;
		const nav = headNavOf(head);
		const item = lastNavItemOf(nav);
		let left = 0;
		if (nav && item) {
			const nRect = rect(nav);
			const iRect = rect(item);
			left = iRect.right - nRect.left;
		}
		// 紧跟最后一枚标签右侧，宽度 = 剩余空间（不能强制更宽，否则会盖住标签）。
		const available = Math.max(pageRect.width - left, 0);
		head.style.cssText = `left:${left}px;width:${available}px`;
	};
}

/** 列表配置回调：同样必须挂在真实元素上（初始化时可能还没挂载）。 */
export function bindUiListConfig(list: UIListNodeShape): void {
	const element = list.element;
	getListConfig(element).onCreate = function (this: UIShape, item: UINodeShape) {
		UI.registerPreset!(item);
		UI.loadElement!(item);
		UI.updateElement!(item);
	} as (item: unknown) => void;

	getListConfig(element).onRemove = function (this: UIShape, item: UINodeShape) {
		UI.updateElement!(item);
	} as (item: unknown) => void;

	getListConfig(element).onDelete = function (this: UIShape, item: UINodeShape) {
		UI.unregisterPreset!(item);
		UI.deleteElement!(item);
		UI.updateHover!();
		UI.updateTarget!();
		UIEngine.requestRendering!.call(UI);
	} as (item: unknown) => void;

	getListConfig(element).onResume = function (this: UIShape, item: UINodeShape) {
		UI.registerPreset!(item);
		UI.loadElement!(item);
		UI.updateElement!(item);
	} as (item: unknown) => void;

	getListConfig(element).onDragStart = function (event: DragEvent, item: unknown): void {
		const meta = UI.meta;
		if (!meta || !item) return;
		const node = item as UINodeShape;
		const objectPath: string[] = [];
		let parent = node.parent ?? null;
		while (parent) {
			if (typeof parent.name === 'string' && parent.name) objectPath.unshift(parent.name);
			parent = parent.parent ?? null;
		}
		if (node.name) objectPath.push(node.name);
		writeObjectDrag(event, [
			objectDragRef({
				assetType: 'ui',
				assetId: meta.guid,
				assetPath: meta.path,
				kind: 'ui-element',
				id: node.presetId || node.name || node.class,
				name: node.name || node.class,
				className: node.class,
				objectPath,
				summary: ['界面元素', node.class, objectPath.join(' / ')]
					.filter(Boolean)
					.join(' · ')
			})
		]);
	};
}

/** 列表头上方搜索框的定位（窗口 resize / 打开文件 / 面板尺寸变化后都要跑一次）。 */
export const updateListHead = function (): void {
	UI.list.updateHead?.();
};

export const uiListMembers = {
	searcherInput,
	listKeydown,
	listPointerdown,
	listSelect,
	listRecord,
	listPopup,
	listOpen,
	listRename,
	listChange,
	listPageResize
};

// 模块加载时列表可能还没挂载（UI 页懒挂载）：有真实句柄就先补挂，页面挂载后由
// `ui-initialize` 的 rebindUiList 再补一次。
if (UI.list?.element) {
	bindUiListMembers(UI.list);
	bindUiListConfig(UI.list);
}
