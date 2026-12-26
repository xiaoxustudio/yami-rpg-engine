import { getUiNode, uiNodes, UI_NODE_IDS } from '@app/composables/ui-nodes';
import { controlApiOfElement } from '@app/utils/control-instance';
import { textBoxApiOf } from '@app/utils/text-box-api';
import { queryElementsByIds } from '@app/utils/dom';
import { elementDataOf, treeListHandleOf } from '@open-yami/ui-kit';
import { getListConfig } from '@open-yami/ui-kit';
import type { UIShape, UINodeShape, UIControlPoints, UIListNodeShape } from './ui-singleton.ts';
import { UIEngine } from './ui-engine.ts';
import { bindUiListConfig, bindUiListMembers } from './ui-list.ts';
import type { DynamicShape } from '@app/types/shapes.ts';
import { addScrollbars, hide, on, write } from '@app/utils/element-utils.ts';
import { Timer } from '@app/utils/timer';
import { File } from '@app/file/file-system-core.ts';
import { History } from '@app/tools/history.ts';
import { Reference } from '@app/log/related-references.ts';
import { GL } from '@app/engine/webgl/webgl-init.ts';
import { ImageTexture } from '@app/engine/webgl/image-texture.ts';
import { Matrix } from '@app/engine/webgl/matrix2.ts';
import { getUIStore } from '@app/stores/ui';
import type { YamiElement } from '@app/types/element-api';
import { roundTo } from '@app/utils/math';

let uiEngineInitialized = false;

/** 初始化 UI 域模块的 DOM 引用与状态（幂等：重复调用直接返回）。 */
const initialize = function (this: UIShape) {
	if (uiEngineInitialized) return;
	this.page = getUiNode('page') as YamiElement;
	this.head = (getUiNode('head') ??
		queryElementsByIds([UI_NODE_IDS.head])[0] ??
		null) as YamiElement;
	this.body = hide(
		(getUiNode('body') ?? queryElementsByIds([UI_NODE_IDS.body])[0] ?? null) as YamiElement
	);
	this.screen = getUiNode('screen') as YamiElement & {
		rawScrollLeft: number;
		rawScrollTop: number;
	};
	const oldMarquee = this.marquee;
	this.marquee = getUiNode('marquee') as YamiElement;
	if (oldMarquee && this.marquee && oldMarquee !== this.marquee) {
		Object.assign(this.marquee, oldMarquee);
	}
	this.searcher =
		(uiNodes.getTarget('searcher') as UIShape['searcher'] | null) ??
		(controlApiOfElement(getUiNode('searcher')) as UIShape['searcher'] | null) ??
		({} as UIShape['searcher']);
	const oldList = this.list;
	const listElement = getUiNode('list');
	this.list =
		(treeListHandleOf(listElement) as UIListNodeShape | null) ?? ({} as UIListNodeShape);
	if (oldList && this.list && oldList !== this.list) {
		Object.assign(this.list, oldList);
	}
	if (listElement && this.list.element) {
		// 窗口/列表的补挂只在真实句柄上有效（模块加载时列表可能还没挂载）
		bindUiListMembers(this.list);
		bindUiListConfig(this.list);
	}
	if (listElement) {
		elementDataOf<{ page?: HTMLElement | null }>(listElement).page = uiNodes
			.pickHandle('elementPage')
			?.element() as YamiElement;
		elementDataOf<{ head: HTMLElement }>(listElement).head = getUiNode(
			'listHead'
		) as YamiElement;
	}
	if (this.screen) addScrollbars(this.screen);

	const points: UIControlPoints = {
		rotate: {
			TL: { x: 0, y: 0, angle: 225 },
			TR: { x: 0, y: 0, angle: 315 },
			BL: { x: 0, y: 0, angle: 135 },
			BR: { x: 0, y: 0, angle: 45 }
		},
		resize: {
			T: { x: 0, y: 0, angle: 270 },
			L: { x: 0, y: 0, angle: 180 },
			R: { x: 0, y: 0, angle: 0 },
			B: { x: 0, y: 0, angle: 90 },
			TL: { x: 0, y: 0, angle: 225 },
			TR: { x: 0, y: 0, angle: 315 },
			BL: { x: 0, y: 0, angle: 135 },
			BR: { x: 0, y: 0, angle: 45 }
		},
		list: []
	};
	points.list = [
		points.rotate.TL,
		points.rotate.TR,
		points.rotate.BL,
		points.rotate.BR,
		points.resize.T,
		points.resize.L,
		points.resize.R,
		points.resize.B,
		points.resize.TL,
		points.resize.TR,
		points.resize.BL,
		points.resize.BR
	];
	this.controlPoints = points;

	void File.get!({
		local: 'Images/ui_control_point.png',
		type: 'image'
	}).then((image: HTMLImageElement & { guid?: string }) => {
		if (!image) return;
		image.guid = 'ui:control-point';
		const texture = new ImageTexture(image);
		this.controlPointTexture = texture;
		texture.base!.protected = true;
	});

	this.translationTimer = new Timer({
		duration: Infinity,
		update: (_timer: Timer) => {
			if (getUIStore().state === 'open' && this.dragging === null) {
				const key = this.translationKey;
				const step = (Timer.deltaTime * 1.5) / this.scale;
				let x = 0;
				let y = 0;
				if (key & 0b0001) {
					x -= step;
				}
				if (key & 0b0010) {
					y -= step;
				}
				if (key & 0b0100) {
					x += step;
				}
				if (key & 0b1000) {
					y += step;
				}
				const screen = this.screen;
				const sl = screen.scrollLeft;
				const st = screen.scrollTop;
				const cx = roundTo(this.centerX + x, 4);
				const cy = roundTo(this.centerY + y, 4);
				UIEngine.updateCamera!.call(this, cx, cy);
				UIEngine.updateTransform!.call(this);
				if (screen.scrollLeft !== sl || screen.scrollTop !== st) {
					UIEngine.requestRendering!.call(this);
					this.marquee.resize();
					this.screen.updateScrollbars();
				}
			} else {
				return false;
			}
		}
	});

	this.zoomTimer = new Timer({
		duration: 80,
		update: (timer: Timer) => {
			if (getUIStore().state === 'open') {
				const { elapsed, duration, start, end } = timer;
				const time = elapsed / duration;
				this.scale = start * (1 - time) + end * time;
				this.resize!();
				UIEngine.requestRendering!.call(this);
			} else {
				this.scale = timer.end;
				return false;
			}
		}
	});

	this.padding = 800;

	this.matrix = new Matrix();
	getUIStore().matrix = this.matrix;

	this.inspectorTypeMap = {
		image: 'uiImage',
		text: 'uiText',
		textbox: 'uiTextBox',
		dialogbox: 'uiDialogBox',
		progressbar: 'uiProgressBar',
		button: 'uiButton',
		animation: 'uiAnimation',
		video: 'uiVideo',
		window: 'uiWindow',
		container: 'uiContainer',
		reference: 'uiReference'
	};

	textBoxApiOf(this.searcher)?.addCloseButton();

	// 页面懒挂载时 list 可能是空句柄：此时不要碰 getListConfig（WeakMap 不接收 undefined，
	// 抛错会中断 initialize，后续 zoomTimer/screen 等成员永远建不出来）。
	const { list } = this;
	if (list?.element) {
		getListConfig(list.element).removable = true;
		getListConfig(list.element).renamable = true;
		list.bind(() => getUIStore().nodes);
	}

	History.processors['ui-object-create'] = (
		operation: string,
		data: { response: { item: UINodeShape } & Record<string, unknown> }
	) => {
		const { response } = data;
		list.restore(operation, response);
	};
	History.processors['ui-object-delete'] = (
		operation: string,
		data: { response: { item: UINodeShape } & Record<string, unknown> }
	) => {
		const { response } = data;
		list.restore(operation, response);
	};
	History.processors['ui-object-remove'] = (
		operation: string,
		data: { response: { item: UINodeShape } & Record<string, unknown> }
	) => {
		const { response } = data;
		const { item } = response;
		list.restore(operation, response);
		this.updateElement!(item);
	};
	History.processors['ui-object-toggle'] = (
		operation: string,
		data: { item: UINodeShape; oldValue: boolean; newValue: boolean }
	) => {
		const { item, oldValue, newValue } = data;
		if (operation === 'undo') {
			item.enabled = oldValue;
		} else {
			item.enabled = newValue;
		}
		list.update();
		this.planToSave!();
	};
	History.processors['ui-object-hidden'] = (
		operation: string,
		data: {
			item: UINodeShape;
			oldValues1: unknown[];
			oldValues2: unknown[];
			newValue: boolean;
		}
	) => {
		const { item, oldValues1, oldValues2, newValue } = data;
		const { instance } = item;
		if (operation === 'undo') {
			list.restoreRecursiveStates(item, 'hidden', oldValues1);
			list.restoreRecursiveStates(instance, 'visible', oldValues2);
		} else {
			list.setRecursiveStates(item, 'hidden', newValue);
			list.setRecursiveStates(instance, 'visible', !newValue);
		}
		list.update();
		UIEngine.requestRendering!.call(this);
		this.planToSave!();
	};
	History.processors['ui-object-locked'] = (
		operation: string,
		data: { item: UINodeShape; oldValues: unknown[]; newValue: boolean }
	) => {
		const { item, oldValues, newValue } = data;
		if (operation === 'undo') {
			list.restoreRecursiveStates(item, 'locked', oldValues);
		} else {
			list.setRecursiveStates(item, 'locked', newValue);
		}
		list.update();
		this.planToSave!();
	};
	History.processors['ui-target-anchor'] = (
		_operation: string,
		data: { editor: DynamicShape; target: UINodeShape; anchorX: number; anchorY: number }
	) => {
		const { editor, target, anchorX, anchorY } = data;
		const { transform } = target;
		const instances = target.instances!;
		data.anchorX = transform.anchorX;
		data.anchorY = transform.anchorY;
		instances.setProperty('transform-anchorX', anchorX);
		instances.setProperty('transform-anchorY', anchorY);
		if (editor.target === target) {
			write(editor, { anchorX, anchorY });
		}
		instances.resize();
		this.setTarget!(target);
		UIEngine.requestRendering!.call(this);
		this.planToSave!();
	};
	History.processors['ui-target-shift'] = (
		_operation: string,
		data: { editor: DynamicShape; target: UINodeShape; x: number; y: number }
	) => {
		const { editor, target, x, y } = data;
		const { transform } = target;
		const instances = target.instances!;
		data.x = transform.x;
		data.y = transform.y;
		instances.setProperty('transform-x', x);
		instances.setProperty('transform-y', y);
		if (editor.target === target) {
			write(editor, { x, y });
		}
		instances.resize();
		this.setTarget!(target);
		UIEngine.requestRendering!.call(this);
		this.planToSave!();
	};
	History.processors['ui-target-resize'] = (
		_operation: string,
		data: { editor: DynamicShape; target: UINodeShape; width: number; height: number }
	) => {
		const { editor, target, width, height } = data;
		const { transform } = target;
		const instances = target.instances!;
		data.width = transform.width;
		data.height = transform.height;
		instances.setProperty('transform-width', width);
		instances.setProperty('transform-height', height);
		if (editor.target === target) {
			write(editor, { width, height });
		}
		instances.resize();
		this.setTarget!(target);
		UIEngine.requestRendering!.call(this);
		this.planToSave!();
	};
	History.processors['ui-target-rotate'] = (
		_operation: string,
		data: { editor: DynamicShape; target: UINodeShape; rotation: number }
	) => {
		const { editor, target, rotation } = data;
		const { transform } = target;
		const instances = target.instances!;
		data.rotation = transform.rotation;
		instances.setProperty('transform-rotation', rotation);
		if (editor.target === target) {
			write(editor, { rotation });
		}
		instances.resize();
		this.setTarget!(target);
		UIEngine.requestRendering!.call(this);
		this.planToSave!();
	};

	window.addEventListener('themechange', this.themechange!);
	window.addEventListener('localizationchange', this.localizationchange!);
	window.addEventListener('keydown', this.keydown!);
	window.addEventListener('keydown', Reference.getKeydownListener!(list));
	on(this.page, 'resize', this.windowResize!);
	on(GL.canvas, 'webglcontextrestored', this.webglRestored!);
	on(this.screen, 'userscroll', this.screenUserscroll!);
	on(this.screen, 'blur', this.screenBlur!);
	on(this.marquee, 'pointermove', this.marqueePointermove!);
	on(this.marquee, 'pointerleave', this.marqueePointerleave!);
	on(this.searcher, 'input', this.searcherInput!);
	on(this.searcher, 'compositionend', this.searcherInput!);
	on(list, 'keydown', this.listKeydown!);
	on(list, 'pointerdown', this.listPointerdown!);
	on(list, 'pointerdown', Reference.getPointerdownListener!(list), {
		capture: true
	});
	on(elementDataOf<{ page?: HTMLElement | null }>(list).page, 'resize', this.listPageResize!);
	uiEngineInitialized = true;
};

/**
 * 页面懒挂载后重新绑定 UI 列表。
 *
 * `PaletteNode` 用 `v-if`：UI 页未激活时列表元素还没挂，引擎初始化只能拿到空句柄；
 * 等页面激活、`TreeList` 建出句柄后由 `UiElementPanel` 调这里补一次。
 */
/** 页面懒挂载后重取引擎节点：initialize 可能早于 UI 页挂载，节点为 null。 */
export const rebindUiNodes = function (this: UIShape): void {
	const page = getUiNode('page');
	if (page) this.page = page as UIShape['page'];
	const head = getUiNode('head');
	if (head) this.head = head as UIShape['head'];
	const body = getUiNode('body');
	if (body) this.body = hide(body as UIShape['body']);
	const screen = getUiNode('screen');
	if (screen && screen !== this.screen) {
		this.screen = screen as UIShape['screen'];
		addScrollbars(this.screen);
	}
	const marquee = getUiNode('marquee');
	if (marquee) this.marquee = marquee as UIShape['marquee'];
	const searcher =
		(uiNodes.getTarget('searcher') as UIShape['searcher'] | null) ??
		(controlApiOfElement(getUiNode('searcher')) as UIShape['searcher'] | null);
	if (searcher && searcher !== this.searcher) {
		this.searcher = searcher;
		textBoxApiOf(this.searcher)?.addCloseButton();
	}
	rebindUiList.call(this);
};

export const rebindUiList = function (this: UIShape): void {
	const listElement = getUiNode('list');
	const list = listElement ? (treeListHandleOf(listElement) as UIListNodeShape | null) : null;
	if (!list) return;
	this.list = list;
	bindUiListMembers(list);
	bindListConfigColumns(listElement!, list);
	list.bind(() => getUIStore().nodes);
	list.update();
};

const bindListConfigColumns = function (listElement: HTMLElement, list: UIListNodeShape): void {
	bindUiListConfig(list);
	elementDataOf<{ page?: HTMLElement | null }>(listElement).page = uiNodes
		.pickHandle('elementPage')
		?.element();
	elementDataOf<{ head?: HTMLElement | null }>(listElement).head = getUiNode('listHead');
	getListConfig(listElement).removable = true;
	getListConfig(listElement).renamable = true;
};

export type UIInitializeMembers = { initialize: (this: UIShape) => void };

export const uiInitializeMembers: UIInitializeMembers = { initialize };
