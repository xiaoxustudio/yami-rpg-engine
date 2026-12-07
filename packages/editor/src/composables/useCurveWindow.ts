import { animationNodes } from '@app/composables/animation-nodes';
import { addClass, hide, on, rect, removeClass, show, write } from '@app/utils/element-utils.ts';
import { controlApiOfElement } from '@app/utils/control-instance';
import { elementDataValueOf } from '@yami/ui-kit';
import { Timer } from '@app/utils/timer';
import { Animation } from '@app/animation/animation-window.ts';
import { Data } from '@app/data/data-object.ts';
import { Easing } from '@app/data/transition-window.ts';
import { headNavOf, lastNavItemOf } from '@app/engine/layout/layout.ts';
import type { EventPayloadFields, YamiEvent } from '@app/types/editor-event';
import { getDevicePixelContentBoxSize } from '@app/utils/css';
import { getCurveStore } from '@app/stores/curve';

export type CurveState = 'closed' | 'open' | 'suspended';

export type EasingIdPayload = Pick<EventPayloadFields, 'value'>;

export interface CurveFrame {
	easingId?: string;
	key: HTMLElement & { easing?: boolean };
}

export type CurveCanvas = HTMLCanvasElement & {
	context?: CanvasRenderingContext2D;
	gridColor?: string;
	axisColor?: string;
	textColor?: string;
	curveColor?: string;
};

export type CurveList = HTMLElement & {
	defaultItem: { name: string; value: string };
	setItemNames: ((options: Record<string, string>) => void) | null;
	dataValue: string | null;
	data: unknown;
	loadItems(items: unknown[]): void;
	update(): void;
};

type CurveMapInstance = Float64Array & {
	count: number;
	[i: number]: number;
	update(...points: unknown[]): void;
};

interface CurveWindow {
	state: CurveState;
	page: HTMLElement | null;
	head: HTMLElement | null;
	list: CurveList | null;
	canvas: CurveCanvas | null;
	target: CurveFrame | null;
	index: string | null;
	curveMap: CurveMapInstance | null;
	initialize: () => void;
	open: () => void;
	load: (...args: unknown[]) => void;
	close: () => void;
	suspend: () => void;
	resume: () => void;
	updateHead: () => void;
	updateEasingOptions: () => void;
	updateTimeline: (target: CurveFrame) => void;
	resize: () => void;
	drawCurve: () => void;
	requestRendering: () => void;
	renderingFunction: () => void;
	stopRendering: () => void;
	windowResize: (event?: Event) => void;
	themechange: (event: YamiEvent) => void;
	datachange: (event: YamiEvent) => void;
	easingIdWrite: (event: EasingIdPayload) => void;
	easingIdInput: (event: EasingIdPayload) => void;
	settingsPointerdown: (event: PointerEvent) => void;
}

const curve = {
	get state(): CurveState {
		return getCurveStore().state;
	},
	set state(value: CurveState) {
		getCurveStore().state = value;
	},
	get target(): CurveFrame | null {
		return getCurveStore().target;
	},
	set target(value: CurveFrame | null) {
		getCurveStore().target = value;
	},
	get index(): string | null {
		return getCurveStore().index;
	},
	set index(value: string | null) {
		getCurveStore().index = value;
	}
};

let page: HTMLElement | null = null;
let head: HTMLElement | null = null;
let list: CurveList | null = null;
let canvas: CurveCanvas | null = null;
let curveMap: CurveMapInstance | null = null;

const initialize = (): void => {
	// 骨架节点来自缓动面板交出的表（`pick` 带 id 兜底：引擎初始化可能早于面板挂载）
	page = animationNodes.pickHandle('easing')?.element() ?? null;
	head = animationNodes.pickHandle('easingHead')?.element() ?? null;
	list = animationNodes.pickHandle('easingId')?.element() as CurveList | null;
	canvas = animationNodes.pickHandle('easingCanvas')?.element() as CurveCanvas | null;
	hide(page);
	hide(list);
	if (!page || !list || !canvas) return;

	curveMap = new Easing.CurveMap!();

	list.defaultItem = { name: 'No Easing', value: '' };

	list.setItemNames = function (
		this: HTMLElement & {
			defaultItem?: { name: string; value: string };
			dataValue?: unknown;
			update?: () => void;
		},
		options: Record<string, string>
	) {
		const item = this.defaultItem!;
		const key = item.value;
		const name = options[key];
		if (name !== undefined) {
			item.name = name;
		}
		if (elementDataValueOf(this) !== null) {
			this.update?.();
		}
	};

	window.addEventListener('themechange', themechange as EventListener);
	window.addEventListener('datachange', datachange as EventListener);
	on(page, 'resize', windowResize as (event?: Event) => void);
	on(
		animationNodes.pickHandle('easingSettings'),
		'pointerdown',
		settingsPointerdown as (event: PointerEvent) => void
	);
};

const open = (): void => {
	if (curve.state === 'closed') {
		curve.state = 'open';
		show(page!);
		windowResize();
		updateEasingOptions();
	}
};

const load = (...args: unknown[]): void => {
	const frame = args[0] as CurveFrame;
	if (curve.target !== frame) {
		curve.target = frame;
		if (frame) {
			show(list!);
			write(list, frame.easingId);
		} else {
			hide(list!);
			curve.index = null;
			requestRendering();
		}
	}
};

const close = (): void => {
	if (curve.state !== 'closed') {
		curve.state = 'closed';
		hide(page!);
		stopRendering();
	}
};

const suspend = (): void => {
	if (curve.state === 'open') {
		curve.state = 'suspended';
		stopRendering();
	}
};

const resume = (): void => {
	if (curve.state === 'suspended') {
		curve.state = 'open';
		resize();
		requestRendering();
	}
};

const updateHead = (): void => {
	if (page!.clientWidth !== 0) {
		const nav = headNavOf(head);
		const item = lastNavItemOf(nav);
		if (!nav || !item) return;
		const nRect = rect(nav);
		const iRect = rect(item);
		const left = iRect.right - nRect.left;
		head!.style.left = `${left}px`;
	}
};

const updateEasingOptions = (): void => {
	const currentList = list!;
	const { easings } = Data;
	if (currentList.data !== easings) {
		currentList.data = easings;
		const headItem = currentList.defaultItem;
		const items = Data.createEasingItems!();
		// 缓动下拉是组件节点（元素上不再挂 loadItems）：按根元素反查组件实例
		const api = controlApiOfElement(currentList) as {
			loadItems?(items: unknown[]): void;
		} | null;
		api?.loadItems?.([headItem, ...items]);
	}
};

const updateTimeline = (frameTarget: CurveFrame): void => {
	const easing = !!frameTarget.easingId;
	const { key } = frameTarget;
	if (key.easing !== easing) {
		key.easing = easing;
		if (easing) {
			addClass(key, 'easing');
		} else {
			removeClass(key, 'easing');
		}
	}
};

const resize = (): void => {
	if (curve.state === 'open') {
		const screenBox = getDevicePixelContentBoxSize(page!);
		const screenWidth = screenBox.width;
		const screenHeight = screenBox.height;

		if (canvas!.width !== screenWidth || canvas!.height !== screenHeight) {
			canvas!.width = screenWidth;
			canvas!.height = screenHeight;
		}
	}
};

const drawCurve = (): void => {
	const currentCanvas = canvas!;
	const width = currentCanvas.width;
	const height = currentCanvas.height;
	if (width * height === 0) {
		return;
	}
	const centerX = width >> 1;
	const centerY = height >> 1;
	const spacing = Math.floor(Math.min(width, height) / 12);
	const originX = centerX - spacing * 5;
	const originY = centerY + spacing * 5;
	const fullSize = spacing * 10;

	let { context } = currentCanvas;
	if (!context) {
		context = currentCanvas.context = currentCanvas.getContext('2d', {
			desynchronized: true
		}) as CanvasRenderingContext2D;
	}
	const ctx = context;
	ctx.clearRect(0, 0, width, height);

	ctx.strokeStyle = currentCanvas.gridColor!;
	ctx.setLineDash([1]);
	for (let y = originY % spacing; y < height; y += spacing) {
		ctx.beginPath();
		ctx.moveTo(0, y + 0.5);
		ctx.lineTo(width, y + 0.5);
		ctx.stroke();
	}
	for (let x = originX % spacing; x < width; x += spacing) {
		ctx.beginPath();
		ctx.moveTo(x + 0.5, 0);
		ctx.lineTo(x + 0.5, height);
		ctx.stroke();
	}

	ctx.strokeStyle = currentCanvas.axisColor!;
	ctx.beginPath();
	ctx.moveTo(originX, originY - fullSize + 0.5);
	ctx.lineTo(originX + fullSize + 0.5, originY - fullSize + 0.5);
	ctx.lineTo(originX + fullSize + 0.5, originY);
	ctx.stroke();

	ctx.strokeStyle = currentCanvas.axisColor!;
	ctx.setLineDash([]);
	ctx.beginPath();
	ctx.moveTo(0, originY + 0.5);
	ctx.lineTo(width, originY + 0.5);
	ctx.moveTo(originX + 0.5, 0);
	ctx.lineTo(originX + 0.5, height);
	ctx.stroke();

	ctx.textBaseline = 'top';
	ctx.font = '12px Arial';
	ctx.fillStyle = currentCanvas.textColor!;
	ctx.fillText('TIME', originX + 4, originY + 4);
	ctx.translate(originX, originY);
	ctx.rotate((Math.PI * 3) / 2);
	ctx.fillText('PROGRESSION', 4, -12);
	ctx.setTransform(1, 0, 0, 1, 0, 0);

	switch (curve.index) {
		case null:
			break;
		case '':
			ctx.lineWidth = 2;
			ctx.strokeStyle = currentCanvas.curveColor!;
			ctx.beginPath();
			ctx.moveTo(originX + 0.5, originY + 0.5);
			ctx.lineTo(originX + fullSize + 0.5, originY + 0.5);
			ctx.lineTo(originX + fullSize + 0.5, originY - fullSize + 0.5);
			ctx.stroke();
			ctx.lineWidth = 1;
			break;
		default: {
			ctx.lineWidth = 2;
			ctx.strokeStyle = currentCanvas.curveColor!;
			ctx.beginPath();
			ctx.moveTo(originX + 0.5, originY + 0.5);
			const count = curveMap!.count;
			for (let i = 2; i < count; i += 2) {
				ctx.lineTo(
					originX + curveMap![i] * fullSize + 0.5,
					originY - curveMap![i + 1] * fullSize + 0.5
				);
			}
			ctx.stroke();
			ctx.lineWidth = 1;
			break;
		}
	}
};

const requestRendering = (): void => {
	if (curve.state === 'open') {
		Timer.appendUpdater!('sharedRendering2', renderingFunction as (deltaTime: number) => void);
	}
};

const renderingFunction = (): void => {
	drawCurve();
};

const stopRendering = (): void => {
	Timer.removeUpdater!('sharedRendering2', renderingFunction as (deltaTime: number) => void);
};

const windowResize = (_event?: Event): void => {
	if (page!.clientWidth === 0) {
		return suspend();
	}
	updateHead();
	switch (curve.state) {
		case 'open':
			resize();
			requestRendering();
			break;
		case 'suspended':
			resume();
			break;
	}
};

const themechange = (event: YamiEvent): void => {
	const currentCanvas = canvas!;
	switch (event.value) {
		case 'light':
			currentCanvas.textColor = '#808080';
			currentCanvas.gridColor = '#c0c0c0';
			currentCanvas.axisColor = '#606060';
			currentCanvas.curveColor = '#202020';
			break;
		case 'dark':
			currentCanvas.textColor = '#808080';
			currentCanvas.gridColor = '#404040';
			currentCanvas.axisColor = '#808080';
			currentCanvas.curveColor = '#d8d8d8';
			break;
	}
	requestRendering();
};

const datachange = (event: YamiEvent): void => {
	if (curve.state === 'open' && event.key === 'easings') {
		updateEasingOptions();
		const currentIndex = curve.index;
		if (currentIndex !== null) {
			curve.index = null;
			write(list, currentIndex);
		}
	}
};

const easingIdWrite = (event: EasingIdPayload): void => {
	const id = event.value;
	if (curve.index !== id) {
		curve.index = id;
		requestRendering();
		if (id !== '') {
			const easing = Data.easings.map[id];
			const points = easing?.points ?? [
				{ x: 0, y: 0 },
				{ x: 1, y: 1 }
			];
			const { startPoint, endPoint } = Easing;
			(curveMap as { update(...pts: unknown[]): void }).update(
				startPoint,
				...points,
				endPoint
			);
		}
	}
};

const easingIdInput = (event: EasingIdPayload): void => {
	Animation.planToSave!();
	Animation.history.save({
		type: 'animation-easing-change',
		motion: Animation.motion,
		direction: Animation.direction,
		target: curve.target!,
		easingId: curve.target!.easingId
	});
	curve.target!.easingId = event.value;
	updateTimeline(curve.target!);
};

const settingsPointerdown = (_event: PointerEvent): void => {
	Easing.open!();
};

export function useCurveWindow(): CurveWindow {
	return {
		get state() {
			return curve.state;
		},
		get page() {
			return page;
		},
		get head() {
			return head;
		},
		get list() {
			return list;
		},
		get canvas() {
			return canvas;
		},
		get target() {
			return curve.target;
		},
		get index() {
			return curve.index;
		},
		get curveMap() {
			return curveMap;
		},
		initialize,
		open,
		load,
		close,
		suspend,
		resume,
		updateHead,
		updateEasingOptions,
		updateTimeline,
		resize,
		drawCurve,
		requestRendering,
		renderingFunction,
		stopRendering,
		windowResize,
		themechange,
		datachange,
		easingIdWrite,
		easingIdInput,
		settingsPointerdown
	};
}
