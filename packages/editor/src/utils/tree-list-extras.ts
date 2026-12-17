import type { TreeListElement } from '@app/components/tree-list.ts';

/** 列表行上的附加按钮能用到的方法（由各窗口补挂到句柄上）。 */
export type ExtrasListElement = TreeListElement & {
	canSwitchState?: (item: unknown) => boolean;
	setRecursiveStates?: (item: unknown, key: string, value: boolean | undefined) => unknown[];
	updateFolderState?: (item: unknown, key: string) => void;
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
