import { css, rect } from '../../../utils/dom';
import type { ControlPair } from '../../../utils/control-pair';
import { elementDataOf } from '../../../utils/element-data';
import { setElementApi } from '../../../utils/element-apis';
export interface DragAndDropHintCoords {
	left: number;
	top: number;
	width: number;
	height: number;
}

export interface DragAndDropHintApi {
	left: number;
	top: number;
	width: number;
	height: number;
	upper: boolean;
	target: HTMLElement | null;
	position: string | null;
	measure(item: HTMLElement): DragAndDropHintCoords;
	moveUp(): DragAndDropHintApi;
	moveDown(): DragAndDropHintApi;
	set(coords: DragAndDropHintCoords): void;
}

/** 拖拽提示 = 元素（DOM）+ api（坐标与操作）。 */
export type DragAndDropHintPair = ControlPair<DragAndDropHintApi>;

/** `target` 住在元素数据（WeakMap）里。 */
const hintData = (el: unknown): { target: HTMLElement | null } =>
	elementDataOf<{ target: HTMLElement | null }>(el);

export function attachDragAndDropHintApi(el: HTMLElement): DragAndDropHintApi {
	const hint = el;
	const api = {} as DragAndDropHintApi;
	const state = {
		left: 0,
		top: 0,
		width: 0,
		height: 0,
		upper: false,
		position: null as string | null
	};

	Object.defineProperties(api, {
		left: {
			get: () => state.left,
			set: (value: number) => {
				state.left = value;
			}
		},
		top: {
			get: () => state.top,
			set: (value: number) => {
				state.top = value;
			}
		},
		width: {
			get: () => state.width,
			set: (value: number) => {
				state.width = value;
			}
		},
		height: {
			get: () => state.height,
			set: (value: number) => {
				state.height = value;
			}
		},
		upper: {
			get: () => state.upper,
			set: (value: boolean) => {
				state.upper = value;
			}
		},
		position: {
			get: () => state.position,
			set: (value: string | null) => {
				state.position = value;
			}
		},
		target: {
			get: () => hintData(hint).target,
			set: (value: HTMLElement | null) => {
				hintData(hint).target = value;
			}
		}
	});

	api.measure = function (item: HTMLElement): DragAndDropHintCoords {
		const parent = hint.parentNode as HTMLElement & { borderLeft?: number; borderTop?: number };
		let bl = parent.borderLeft;
		let bt = parent.borderTop;
		if (bl === undefined) {
			const style = css(parent as HTMLElement);
			bl = parseInt(style.borderLeftWidth);
			bt = parseInt(style.borderTopWidth);
			parent.borderLeft = bl;
			parent.borderTop = bt;
		}
		const pRect = rect(parent as HTMLElement);
		const tRect = rect(item);
		const left = tRect.left - pRect.left - bl;
		const top = tRect.top - pRect.top - (bt ?? 0);
		const width = tRect.width;
		const height = tRect.height;
		return { left, top, width, height };
	};

	api.moveUp = function (): DragAndDropHintApi {
		if (!state.upper) {
			state.upper = true;
			hint.style.zIndex = '1';
		}
		return api;
	};

	api.moveDown = function (): DragAndDropHintApi {
		if (state.upper) {
			state.upper = false;
			hint.style.zIndex = '';
		}
		return api;
	};

	api.set = function ({ left, top, width, height }: DragAndDropHintCoords): void {
		if (
			state.left !== left ||
			state.top !== top ||
			state.width !== width ||
			state.height !== height
		) {
			state.left = left;
			state.top = top;
			state.width = width;
			state.height = height;
			hint.style.left = `${left}px`;
			hint.style.top = `${top}px`;
			hint.style.width = `${width}px`;
			hint.style.height = `${height}px`;
		}
	};

	setElementApi(hint, api);

	return api;
}

export function createDragAndDropHintElement(): DragAndDropHintPair {
	const el = document.createElement('div');
	el.classList.add('drag-and-drop-hint');
	return { root: el, api: attachDragAndDropHintApi(el) };
}
