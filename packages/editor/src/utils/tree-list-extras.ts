import { treeListOf, type TreeListElement } from '@app/components/tree-list.ts';

/** 列表行上的附加按钮能用到的方法（由各窗口补挂到句柄上）。 */
export type ExtrasListElement = TreeListElement & {
	canSwitchState?: (item: unknown) => boolean;
	setRecursiveStates?: (item: unknown, key: string, value: boolean | undefined) => unknown[];
	updateFolderState?: (item: unknown, key: string) => void;
};

/**
 * 行内按钮（可见性 / 锁定）落在列表**元素**里，而能力在**句柄**上。
 *
 * B1 迁移后元素不再挂方法：这里按最近的 `.tree-list` 元素反查句柄。
 */
export const extrasListOf = (container: HTMLElement): ExtrasListElement | null => {
	const element = container.closest('.tree-list');
	return element ? (treeListOf(element) as ExtrasListElement | null) : null;
};

/** 补挂方法可能还没装（editor_loaded 之前）：安全调用，未装时返回空数组。 */
export const callSetRecursiveStates = (
	list: ExtrasListElement | null,
	item: unknown,
	key: string,
	value: boolean | undefined
): unknown[] => {
	const fn = list?.setRecursiveStates as
		| ((item: unknown, key: string, value: boolean | undefined) => unknown[])
		| undefined;
	return fn ? fn(item, key, value) : [];
};

export const callCanSwitchState = (list: ExtrasListElement | null, item: unknown): boolean =>
	typeof list?.canSwitchState === 'function' ? list.canSwitchState(item) : true;

export const callUpdateFolderState = (
	list: ExtrasListElement | null,
	item: unknown,
	key: string
): void => {
	list?.updateFolderState?.(item, key);
};
