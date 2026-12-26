import { treeRowCount, treeRowItemAt, type TreeListHost } from '@open-yami/ui-kit';
import { presetElementNodes } from '@app/composables/window-nodes';
import type { ControlApi } from '@app/composables/control-refs';
import { getWindowStore } from '@app/stores/window';
import { getFocus, on, read, write } from '@app/utils/element-utils';
import { controlApiOfElement } from '@app/utils/control-instance';
import { treeListOf } from '@app/components/tree-list.ts';
import { Data } from '@app/data/data-object.ts';
import { getUIStore } from '@app/stores/ui';

export type PresetElementNode = {
	class: string;
	name: string;
	expanded?: boolean;
	presetId?: string;
	children?: PresetElementNode[];
};

export interface PresetElementListItem {
	class: string;
	presetId?: string;
}

export type PresetElementList = TreeListHost;

export type PresetElementTarget = {
	input?: (presetId: string) => void;
};

interface PresetElementWindow {
	ui: ControlApi;
	list: PresetElementList;
	searcher: ControlApi;
	target: PresetElementTarget | null;
	nodes: PresetElementNode[] | null;
	initialize: () => void;
	open: (target: PresetElementTarget) => void;
	buildNodes: (nodes: PresetElementNode[]) => PresetElementNode[];
	getDefaultPresetId: () => string;
	windowClosed: (event: Event) => void;
	uiIdWrite: (event: Event & { value?: string }) => void;
	listOpen: (event: Event) => void;
	searcherKeydown: (event: KeyboardEvent) => void;
	searcherInput: (event: { value?: string }) => void;
	confirm: (event?: Event) => void;
}

let ui: ControlApi;
let list: PresetElementList;
let searcher: ControlApi;
let target: PresetElementTarget | null = null;
let nodes: PresetElementNode[] | null = null;
let initializedElement: PresetElementList | null = null;

const controlOf = (key: 'ui' | 'searcher' | 'frame'): ControlApi | null => {
	const target = presetElementNodes.getTarget(key) as ControlApi | null;
	if (target) return target;
	return controlApiOfElement(presetElementNodes.pickHandle(key)?.element()) as ControlApi | null;
};

function initialize(): void {
	const listTarget = presetElementNodes.getTarget('list') as {
		list?: PresetElementList | null;
	} | null;
	const current =
		listTarget?.list ?? treeListOf(presetElementNodes.pickHandle('list')?.element());
	if (!current) return;
	if (initializedElement === current) return;
	initializedElement = current;
	ui = controlOf('ui')!;
	list = current;
	searcher = controlOf('searcher')!;
	const frame = controlOf('frame');
	list.bind(() => nodes);
	on(searcher, 'keydown', searcherKeydown);
	on(frame, 'closed', windowClosed);
}

function open(openTarget: PresetElementTarget): void {
	target = openTarget;
	getWindowStore().open('presetElement');

	const presetId = read(openTarget) || (getUIStore().target?.presetId ?? '');
	const uiId = Data.uiPresets[presetId]?.uiId ?? getUIStore().meta?.guid ?? '';
	write(ui, uiId);
	getFocus(ui);
	const item = list.getItemByProperties({ presetId });
	if (item) {
		list.select(item);
		list.expandToSelection();
		list.scrollToSelection('middle');
	}
}

function buildNodes(sourceNodes: PresetElementNode[]): PresetElementNode[] {
	const length = sourceNodes.length;
	const built = Array.from<PresetElementNode>({ length: length });
	for (let i = 0; i < length; i++) {
		const node = sourceNodes[i];
		built[i] = {
			class: node.class,
			name: node.name,
			expanded: node.expanded,
			presetId: node.presetId,
			children: buildNodes(node.children ?? [])
		};
	}
	return built;
}

function getDefaultPresetId(): string {
	return getUIStore().target?.presetId ?? '';
}

function windowClosed(_event: Event): void {
	target = null;
	nodes = null;
	list.clear();
}

function uiIdWrite(event: Event & { value?: string }): void {
	if (!event.value) return;
	const ui = Data.ui[event.value];
	const built = ui ? buildNodes(ui.nodes ?? []) : [];
	nodes = built;
	list.update();
	if (built.length !== 0) {
		list.select(built[0]);
		list.scrollTop = 0;
	} else {
		list.unselect();
	}
}

function listOpen(_event: Event): void {
	confirm();
}

function searcherKeydown(event: KeyboardEvent): void {
	switch (event.code) {
		case 'ArrowUp':
		case 'ArrowDown':
			event.preventDefault();
			list.selectRelative(event.code.slice(5).toLowerCase());
			break;
		case 'PageUp':
			list.pageUp(true);
			break;
		case 'PageDown':
			list.pageDown(true);
			break;
	}
}

function searcherInput(event: { value?: string }): void {
	const text = event.value ?? '';
	list.searchNodes(text);
	const count = treeRowCount(list);
	for (let i = 0; i < count; i++) {
		const item = treeRowItemAt<PresetElementListItem>(list, i);
		if (item !== undefined && item.class !== 'folder') {
			list.select(item);
			break;
		}
	}
}

function confirm(_event?: Event): void {
	// 控件方法只在实例上：read 负责从元素反查实例（元素只剩 DOM）
	const uiId = read(ui);
	if (!uiId) {
		return getFocus(ui);
	}
	const node = list.read() as PresetElementNode | null;
	const presetId = node?.presetId;
	if (!presetId) {
		return getFocus(list);
	}
	target?.input?.(presetId);
	getWindowStore().close('presetElement');
}

export const PresetElement: PresetElementWindow = {
	get ui() {
		return ui;
	},
	get list() {
		return list;
	},
	get searcher() {
		return searcher;
	},
	get target() {
		return target;
	},
	get nodes() {
		return nodes;
	},
	initialize,
	open,
	buildNodes,
	getDefaultPresetId,
	windowClosed,
	uiIdWrite,
	listOpen,
	searcherKeydown,
	searcherInput,
	confirm
};

export function usePresetElementWindow(): PresetElementWindow {
	return {
		get ui() {
			return ui;
		},
		get list() {
			return list;
		},
		get searcher() {
			return searcher;
		},
		get target() {
			return target;
		},
		get nodes() {
			return nodes;
		},
		initialize,
		open,
		buildNodes,
		getDefaultPresetId,
		windowClosed,
		uiIdWrite,
		listOpen,
		searcherKeydown,
		searcherInput,
		confirm
	};
}
