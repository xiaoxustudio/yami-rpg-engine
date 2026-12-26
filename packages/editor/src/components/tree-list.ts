import {
	createTreeListHandle,
	treeListHandleOf,
	treeListPrototype,
	treeListStatics,
	type TreeListHost
} from '@open-yami/ui-kit';
import { Menu } from './menu-list.ts';
import { createDetachedElement } from '@app/utils/dom';

const getMenuState = (): string => Menu.state;

interface TreeListStaticsType {
	createParents: typeof treeListStatics.createParents;
	deleteCaches: typeof treeListStatics.deleteCaches;
	textBox: HTMLElement & { input: HTMLInputElement };
	// oxlint-disable-next-line no-explicit-any
	prototype: Record<string, (...args: any[]) => any>;
}

export const TreeList: TreeListStaticsType = {
	createParents: treeListStatics.createParents,
	deleteCaches: treeListStatics.deleteCaches,
	get textBox() {
		return treeListStatics.textBox;
	},
	prototype: treeListPrototype
};

/**
 * 窗口 / 引擎拿到句柄后**补挂**的方法面（`list.copy = …`）。
 *
 * 它们不是 ui-kit 定义的宿主能力，而是各窗口自己的列表操作；声明集中在这里，避免每个窗口
 * 各写一半。补挂发生在 `ensureDomBound` / `initialize` 里，早于这些方法的调用点。
 */
export interface TreeListPatches {
	saveScroll(): void;
	restoreScroll(): void;
	cancelSearch(): void;
	createFolder(): object;
	createItem(): object;
	createAttribute(): object;
	createVariable(): object;
	createString(): object;
	updateTextNode(...args: unknown[]): unknown;
	updateHead(): unknown;
	restore(operation: string, response: unknown): void;
	restoreRecursiveStates(...args: unknown[]): unknown;
	setRecursiveStates(...args: unknown[]): unknown;
	restoreSelection(...args: unknown[]): unknown;
	saveSelection(...args: unknown[]): unknown;
	searchNodesDebounced(keyword: string | RegExp): void;
	copy(item?: unknown): void;
	paste(...args: unknown[]): void;
	delete(item?: unknown): void;
	duplicate(item?: unknown): void;
	edit(item?: unknown): void;
	toggle(item?: unknown): void;
	insert(...args: unknown[]): void;
	wraps: unknown[];
}

/** 树列表句柄在 editor 侧的完整面：宿主能力 + 窗口补挂。 */
export type TreeListElement = TreeListHost & TreeListPatches;

/** 给元素装上树列表句柄；返回句柄（元素上不再挂方法）。 */
export function attachTreeListApi(el: HTMLElement): TreeListElement {
	return createTreeListHandle(el, { getMenuState }) as TreeListElement;
}

export function createTreeList(): TreeListElement {
	const element = createDetachedElement();
	element.classList.add('tree-list');
	return createTreeListHandle(element, { getMenuState }) as TreeListElement;
}

/** 按元素取句柄（窗口模块手里的元素来自骨架表）。 */
export function treeListOf(el: unknown): TreeListElement | null {
	return treeListHandleOf(el) as TreeListElement | null;
}
