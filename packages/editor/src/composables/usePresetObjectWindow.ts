import { treeRowCount, treeRowItemAt } from '@open-yami/ui-kit';
import { presetObjectNodes } from '@app/composables/window-nodes';
import type { ControlApi } from '@app/composables/control-refs';
import { getWindowStore } from '@app/stores/window';
import { getFocus, on, read, write } from '@app/utils/element-utils';
import { controlApiOfElement } from '@app/utils/control-instance';
import { treeListOf } from '@app/components/tree-list.ts';
import type { TreeListHost } from '@open-yami/ui-kit';
import { Data } from '@app/data/data-object.ts';
import { Scene } from '@app/scene/scene-window.ts';

export type PresetObjectNode = {
	class: string;
	name: string;
	expanded?: boolean;
	children?: PresetObjectNode[];
	presetId?: string;
	teamId?: string;
	color?: string;
	red?: number;
	green?: number;
	blue?: number;
	image?: string;
};

export interface PresetObjectListItem {
	class: string;
	presetId?: string;
	teamId?: string;
}

export type PresetObjectListElement = TreeListHost;

export type PresetObjectTarget = {
	filter: string;
	input?: (presetId: string) => void;
};

interface PresetObjectWindow {
	scene: ControlApi;
	list: PresetObjectListElement;
	searcher: ControlApi;
	target: PresetObjectTarget | null;
	nodes: PresetObjectNode[] | null;
	initialize: () => void;
	open: (target: PresetObjectTarget) => void;
	buildNodes: (nodes: PresetObjectNode[], className: string) => PresetObjectNode[];
	getDefaultPresetId: (className?: string) => string;
	windowClosed: (event: Event) => void;
	sceneIdWrite: (event: Event & { value?: string }) => void;
	listOpen: (event: Event) => void;
	searcherKeydown: (event: KeyboardEvent) => void;
	searcherInput: (event: { value?: string }) => void;
	confirm: (event?: Event) => void;
}

let scene: ControlApi;
let list: PresetObjectListElement;
let searcher: ControlApi;
let target: PresetObjectTarget | null = null;
let nodes: PresetObjectNode[] | null = null;
let initializedElement: PresetObjectListElement | null = null;

const controlOf = (key: 'scene' | 'searcher' | 'frame'): ControlApi | null => {
	const target = presetObjectNodes.getTarget(key) as ControlApi | null;
	if (target) return target;
	return controlApiOfElement(presetObjectNodes.pickHandle(key)?.element()) as ControlApi | null;
};

function initialize(): void {
	const listTarget = presetObjectNodes.getTarget('list') as {
		list?: PresetObjectListElement | null;
	} | null;
	const current = listTarget?.list ?? treeListOf(presetObjectNodes.pickHandle('list')?.element());
	if (!current) return;
	if (initializedElement === current) return;
	initializedElement = current;
	scene = controlOf('scene')!;
	list = current;
	searcher = controlOf('searcher')!;
	const frame = controlOf('frame');
	list.bind(() => nodes);
	(searcher as ControlApi & { addCloseButton?(): void }).addCloseButton?.();
	on(searcher, 'keydown', searcherKeydown);
	on(frame, 'closed', windowClosed);
}

function open(openTarget: PresetObjectTarget): void {
	target = openTarget;
	getWindowStore().open('presetObject');

	const presetId = read(openTarget) || (Scene.target?.presetId ?? '');
	const sceneId = Data.scenePresets[presetId]?.sceneId ?? Scene.meta?.guid ?? '';
	write(scene, sceneId);
	getFocus(scene);
	const item = list.getItemByProperties({ presetId });
	if (item) {
		list.select(item);
		list.expandToSelection();
		list.scrollToSelection('middle');
	}
}

function buildNodes(sourceNodes: PresetObjectNode[], className: string): PresetObjectNode[] {
	const built: PresetObjectNode[] = [];
	for (const node of sourceNodes) {
		if (node.class === 'folder') {
			built.push({
				class: node.class,
				name: node.name,
				expanded: node.expanded,
				children: buildNodes(node.children ?? [], className)
			});
			continue;
		}
		if (className === 'any' || node.class === className) {
			built.push({
				class: node.class,
				name: node.name,
				presetId: node.presetId,
				teamId: node.teamId ?? '',
				color: node.color ?? '',
				red: node.red ?? 0,
				green: node.green ?? 0,
				blue: node.blue ?? 0,
				image: node.image ?? ''
			});
		}
	}
	return built;
}

function getDefaultPresetId(className = 'any'): string {
	if (Scene.target && (className === 'any' || Scene.target.class === className)) {
		return Scene.target.presetId;
	}
	return '';
}

function windowClosed(_event: Event): void {
	target = null;
	nodes = null;
	write(searcher, '');
	list.clear();
}

function sceneIdWrite(event: Event & { value?: string }): void {
	if (!event.value) return;
	const scene = Data.scenes[event.value];
	const filter = target!.filter;
	const built = scene ? buildNodes(scene.objects, filter) : [];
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
		const item = treeRowItemAt<PresetObjectListItem>(list, i);
		if (item !== undefined && item.class !== 'folder') {
			list.select(item);
			break;
		}
	}
}

function confirm(_event?: Event): void {
	const node = list.read() as PresetObjectNode | null;
	const presetId = node?.presetId;
	if (!presetId) {
		return getFocus(list);
	}
	target?.input?.(presetId);
	getWindowStore().close('presetObject');
}

export const PresetObject: PresetObjectWindow = {
	get scene() {
		return scene;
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
	sceneIdWrite,
	listOpen,
	searcherKeydown,
	searcherInput,
	confirm
};

export function usePresetObjectWindow(): PresetObjectWindow {
	return {
		get scene() {
			return scene;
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
		sceneIdWrite,
		listOpen,
		searcherKeydown,
		searcherInput,
		confirm
	};
}
