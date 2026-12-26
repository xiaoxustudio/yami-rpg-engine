import { getYamiI18n } from '@app/i18n';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { Window } from '@app/tools/window-object.ts';
import { GlobalClipboard } from '@app/utils/clipboard';
import type { TreeListHost } from '@open-yami/ui-kit';
import { treeRowCount, treeRowIndexOf, treeRowItemAt } from '@open-yami/ui-kit';

const Clipboard = GlobalClipboard;

interface ListItem {
	id: string;
	name: string;
	class?: string;
	element?: unknown;
	[k: string]: unknown;
}

interface ListWithElements {
	addNodeTo?: (item: ListItem, dItem?: object | null) => void;
	deleteNode?: (item: ListItem) => void;
	select?: (item: object) => void;
	copy?: (item: object) => void;
	paste?: (dItem?: object | null) => void;
	delete?: (item: object) => void;
}

interface IdModule {
	idMap: Record<string, unknown>;
	createId: () => string;
}

interface ClosePanelModule {
	closePropertyPanel?: () => void;
	closeContentPanel?: () => void;
}

export interface ListClipboardConfig {
	module: IdModule & ClosePanelModule;
	list: TreeListHost & ListWithElements;
	clipboardKey: string;
}

export function bindListClipboardMethods(config: ListClipboardConfig) {
	const { module, list, clipboardKey } = config;
	const closePanel = () => {
		if (module.closePropertyPanel) module.closePropertyPanel();
		else if (module.closeContentPanel) module.closeContentPanel();
	};

	list.copy = function (item: object) {
		const copy = item as ListItem;
		if (copy && copy.class !== 'folder') {
			Clipboard.write(clipboardKey, copy);
		}
	};

	list.paste = function (dItem?: object | null) {
		const copy = Clipboard.read(clipboardKey) as ListItem;
		if (copy) {
			if (module.idMap[copy.id]) {
				copy.id = module.createId();
				copy.name += ' - Copy';
			}
			this.addNodeTo?.(copy, dItem);
		}
	};

	list.delete = function (item: object) {
		const target = item as ListItem;
		if (target) {
			const get = (key: string) => t('confirmation.' + key);
			Window.confirm!(
				{
					message: t('confirmation.deleteSingleFile', { filename: target.name })
				},
				[
					{
						label: get!('yes'),
						click: () => {
							const index = treeRowIndexOf(this, target);
							this.deleteNode?.(target);
							closePanel();
							const count = treeRowCount(this);
							if (count !== 0) {
								const next = treeRowItemAt<ListItem>(
									this,
									Math.min(Math.max(index, 0), count - 1)
								);
								if (next !== undefined) {
									this.select?.(next);
								}
							}
						}
					},
					{
						label: get!('no')
					}
				]
			);
		}
	};
}
