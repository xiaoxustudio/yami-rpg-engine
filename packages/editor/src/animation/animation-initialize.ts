import { animationNodes, getAnimationDirList } from '@app/composables/animation-nodes';
import { textBoxApiOf } from '@app/utils/text-box-api';
import { treeListOf } from '@app/components/tree-list.ts';
import { elementDataOf } from '@open-yami/ui-kit';
import type { AnimationElement } from '@app/animation/animation-window.ts';
import { Animation } from './animation-window.ts';
import type {
	AnimationMotion,
	AnimationLayer,
	AnimationHistoryObject,
	AnimationHistoryMotionId,
	AnimationHistoryMotionMode,
	AnimationHistoryLayerOperation,
	AnimationHistoryLayerState,
	AnimationHistoryLayerShift,
	AnimationHistoryFrames,
	AnimationHistoryEasing,
	AnimationHistoryTargetShift,
	AnimationHistoryTargetResize,
	AnimationHistoryTargetRotate,
	AnimationHistoryTargetIndex
} from './animation-window.ts';
import { getListConfig } from '@open-yami/ui-kit';
import { addSetScrollMethod, hide, on, write } from '@app/utils/element-utils.ts';
import { Timer } from '@app/utils/timer';
import { Curve } from './curve-window.ts';
import { Inspector } from '@app/inspector/inspector.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { Sprite } from '@app/engine/sprite/sprite.ts';
import { History } from '@app/tools/history.ts';
import { Matrix } from '@app/engine/webgl/matrix2.ts';
import { GL } from '@app/engine/webgl/webgl-init.ts';
import { getAnimationStore } from '@app/stores/animation';
import type { YamiElement } from '@app/types/element-api';
import { roundTo } from '@app/utils/math';
import { objectDragRef, writeObjectDrag } from '@app/services/ai/object-drag.ts';
import { controlApiOfElement } from '@app/utils/control-instance';

Animation.initialize = function (this: typeof Animation) {
	this.page = animationNodes.pickHandle('animation')?.element() as typeof this.page;
	this.head = animationNodes.pickHandle('head')?.element() as typeof this.head;
	this.screen = animationNodes.pickHandle('screen')?.element() as typeof this.screen;
	const oldMarquee = this.marquee;
	this.marquee = animationNodes.pickHandle('marquee')?.element() as typeof this.marquee;
	if (oldMarquee && this.marquee && oldMarquee !== this.marquee) {
		Object.assign(this.marquee, oldMarquee);
	}
	this.body = animationNodes.pickHandle('body')?.element() as AnimationElement;
	this.dirList = (getAnimationDirList() ?? {}) as typeof this.dirList;
	this.searcher =
		(animationNodes.getTarget('searcher') as typeof this.searcher | null) ??
		(controlApiOfElement(animationNodes.pickHandle('searcher')?.element()) as
			| typeof this.searcher
			| null) ??
		({} as typeof this.searcher);
	const oldList = this.list;
	this.list = treeListOf(animationNodes.pickHandle('list')?.element()) as typeof this.list;
	if (oldList && this.list && oldList !== this.list) {
		Object.assign(this.list, oldList);
	}
	elementDataOf<{ page?: HTMLElement | null }>(this.list).page = animationNodes
		.pickHandle('motion')
		?.element() as YamiElement;
	elementDataOf<{ head: HTMLElement }>(this.list).head = animationNodes
		.pickHandle('listHead')
		?.element() as YamiElement;
	const oldLayerList = this.layerList;
	this.layerList = treeListOf(
		animationNodes.pickHandle('layerList')?.element()
	) as typeof this.layerList;
	if (oldLayerList && this.layerList && oldLayerList !== this.layerList) {
		Object.assign(this.layerList, oldLayerList);
	}
	const oldTimeline = this.timeline;
	this.timeline = animationNodes.pickHandle('timeline')?.element() as typeof this.timeline;
	if (oldTimeline && this.timeline && oldTimeline !== this.timeline) {
		Object.assign(this.timeline, oldTimeline);
	}
	elementDataOf<{ head: HTMLElement }>(this.timeline).head = animationNodes
		.pickHandle('timelineHead')
		?.element() as YamiElement;
	this.toolbar = animationNodes.pickHandle('timelineToolbar')?.element() as typeof this.toolbar;
	const oldOuterTimelineList = this.outerTimelineList;
	this.outerTimelineList = animationNodes
		.pickHandle('timelineListOuter')
		?.element() as typeof this.outerTimelineList;
	if (
		oldOuterTimelineList &&
		this.outerTimelineList &&
		oldOuterTimelineList !== this.outerTimelineList
	) {
		Object.assign(this.outerTimelineList, oldOuterTimelineList);
	}
	const oldInnerTimelineList = this.innerTimelineList;
	this.innerTimelineList = animationNodes
		.pickHandle('timelineListInner')
		?.element() as typeof this.innerTimelineList;
	if (
		oldInnerTimelineList &&
		this.innerTimelineList &&
		oldInnerTimelineList !== this.innerTimelineList
	) {
		Object.assign(this.innerTimelineList, oldInnerTimelineList);
	}
	const oldTimelineCursor = this.timelineCursor;
	this.timelineCursor = animationNodes
		.pickHandle('timelineCursor')
		?.element() as typeof this.timelineCursor;
	if (oldTimelineCursor && this.timelineCursor && oldTimelineCursor !== this.timelineCursor) {
		Object.assign(this.timelineCursor, oldTimelineCursor);
	}
	const oldTimelineMarquee = this.timelineMarquee;
	this.timelineMarquee = animationNodes
		.pickHandle('timelineMarquee')
		?.element() as typeof this.timelineMarquee;
	if (oldTimelineMarquee && this.timelineMarquee && oldTimelineMarquee !== this.timelineMarquee) {
		Object.assign(this.timelineMarquee, oldTimelineMarquee);
	}
	this.timelineMarqueeShift = animationNodes
		.pickHandle('timelineMarqueeShift')
		?.element() as typeof this.timelineMarqueeShift;
	this.outerRuler = animationNodes
		.pickHandle('timelineRulerOuter')
		?.element() as typeof this.outerRuler;
	this.innerRuler = animationNodes
		.pickHandle('timelineRulerInner')
		?.element() as typeof this.innerRuler;
	this.outerPointerArea = animationNodes
		.pickHandle('timelinePointerAreaOuter')
		?.element() as typeof this.outerPointerArea;
	this.innerPointerArea = animationNodes
		.pickHandle('timelinePointerAreaInner')
		?.element() as typeof this.innerPointerArea;
	this.pointer = animationNodes.pickHandle('timelinePointer')?.element() as typeof this.pointer;
	if (this.screen) addSetScrollMethod(this.screen);
	hide(this.body);
	hide(this.timeline);
	hide(this.timelineCursor);
	hide(this.timelineMarquee);
	hide(this.timelineMarqueeShift);

	const rectRotate = {
		TL: { x: 0, y: 0, angle: 225 },
		TR: { x: 0, y: 0, angle: 315 },
		BL: { x: 0, y: 0, angle: 135 },
		BR: { x: 0, y: 0, angle: 45 }
	};
	const rectResize = {
		T: { x: 0, y: 0, angle: 270 },
		L: { x: 0, y: 0, angle: 180 },
		R: { x: 0, y: 0, angle: 0 },
		B: { x: 0, y: 0, angle: 90 },
		TL: { x: 0, y: 0, angle: 225 },
		TR: { x: 0, y: 0, angle: 315 },
		BL: { x: 0, y: 0, angle: 135 },
		BR: { x: 0, y: 0, angle: 45 }
	};
	const points = {
		jointRotate: {},
		rectRotate,
		rectResize,
		rectList: [
			rectRotate.TL,
			rectRotate.TR,
			rectRotate.BL,
			rectRotate.BR,
			rectResize.T,
			rectResize.L,
			rectResize.R,
			rectResize.B,
			rectResize.TL,
			rectResize.TR,
			rectResize.BL,
			rectResize.BR
		]
	};
	this.controlPoints = points;

	this.translationTimer = new Timer({
		duration: Infinity,
		update: (_timer: Timer) => {
			if (getAnimationStore().state === 'open' && this.dragging === null) {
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
				this.updateCamera!(cx, cy);
				this.updateTransform!();
				if (screen.scrollLeft !== sl || screen.scrollTop !== st) {
					this.requestRendering!();
					this.marquee.resize();
				}
			} else {
				return false;
			}
		}
	});

	this.zoomTimer = new Timer({
		duration: 80,
		update: (timer: Timer) => {
			if (getAnimationStore().state === 'open') {
				const { elapsed, duration, start, end } = timer;
				const time = elapsed / duration;
				this.scale = start * (1 - time) + end * time;
				this.resize!();
				this.requestRendering!();
			} else {
				this.scale = timer.end;
				return false;
			}
		}
	});

	this.dirTags = {
		'1-dir': ['→'],
		'1-dir-mirror': ['→'],
		'2-dir': ['←', '→'],
		'2-dir-mirror': ['↘', '↗'],
		'3-dir-mirror': ['↓', '→', '↑'],
		'4-dir': ['↓', '←', '→', '↑'],
		'5-dir-mirror': ['↓', '→', '↑', '↘', '↗'],
		'8-dir': ['↓', '←', '→', '↑', '↙', '↘', '↖', '↗']
	};

	this.padding = 800;

	this.matrix = new Matrix();

	this.inspectorTypeMap = {
		joint: 'animJointFrame',
		sprite: 'animSpriteFrame',
		particle: 'animParticleFrame',
		sound: 'animSoundFrame'
	};

	textBoxApiOf(this.searcher)?.addCloseButton();

	const { list } = this;
	getListConfig(list).removable = true;
	list.bind(() => this.motions);
	getListConfig(list).updaters.push((item: unknown) =>
		list.updateItemName(item as AnimationMotion)
	);
	getListConfig(list).onDragStart = function (event: DragEvent, item: unknown): void {
		const meta = Animation.meta;
		if (!meta || !item) return;
		const motion = item as AnimationMotion;
		const name =
			typeof motion.name === 'string' && motion.name.length > 0 ? motion.name : motion.id;
		writeObjectDrag(event, [
			objectDragRef({
				assetType: 'animation',
				assetId: meta.guid,
				assetPath: meta.path,
				kind: 'animation-motion',
				id: motion.id,
				name,
				objectPath: [name],
				summary: ['动画动作', name].filter(Boolean).join(' · ')
			})
		]);
	};

	const { layerList } = this;
	getListConfig(layerList).removable = true;
	getListConfig(layerList).renamable = true;
	layerList.bind(() => this.layers);
	getListConfig(layerList).onDragStart = function (event: DragEvent, item: unknown): void {
		const meta = Animation.meta;
		if (!meta || !item) return;
		const layer = item as AnimationLayer;
		const index = Animation.layers.indexOf(layer);
		const rawName = (layer as { name?: unknown }).name;
		const name =
			typeof rawName === 'string' && rawName.length > 0
				? rawName
				: layer.class || `图层 ${index + 1}`;
		writeObjectDrag(event, [
			objectDragRef({
				assetType: 'animation',
				assetId: meta.guid,
				assetPath: meta.path,
				kind: 'animation-layer',
				id: `${index}`,
				name,
				className: layer.class,
				objectPath: [name],
				summary: ['动画图层', layer.class, name].filter(Boolean).join(' · ')
			})
		]);
	};
	layerList.restoreRecursiveStates = Scene.list.restoreRecursiveStates as (
		...args: unknown[]
	) => unknown;
	layerList.setRecursiveStates = Scene.list.setRecursiveStates as (...args: unknown[]) => unknown;

	History.processors['animation-object-create'] = (
		operation: string,
		data: AnimationHistoryObject
	) => {
		const { response } = data;
		list.restore(operation, response as { type: string; [k: string]: unknown });
	};
	History.processors['animation-object-delete'] = (
		operation: string,
		data: AnimationHistoryObject
	) => {
		const { response } = data;
		list.restore(operation, response as { type: string; [k: string]: unknown });
	};
	History.processors['animation-object-remove'] = (
		operation: string,
		data: AnimationHistoryObject
	) => {
		const { response } = data;
		list.restore(operation, response as { type: string; [k: string]: unknown });
	};
	History.processors['animation-motion-id-change'] = (
		_operation: string,
		data: AnimationHistoryMotionId
	) => {
		const { motion, id } = data;
		data.id = motion.id;
		motion.id = id;
		list.update();
		list.select(motion);
		list.scrollToSelection();
		Animation.planToSave!();
	};
	History.processors['animation-motion-mode-change'] = (
		_operation: string,
		data: AnimationHistoryMotionMode
	) => {
		const { motion, direction, mode, dirCases } = data;
		data.mode = motion.mode;
		data.dirCases = motion.dirCases;
		motion.mode = mode;
		motion.dirCases = dirCases;
		list.update();
		list.select(motion);
		list.scrollToSelection();
		Inspector.open!('animMotion', motion);
		write(Inspector.animMotion, { mode });
		Animation.createDirItems!();
		Animation.setDirection!(direction);
		Animation.planToSave!();
	};
	History.processors['animation-layer-rename'] = (
		operation: string,
		data: AnimationHistoryLayerOperation
	) => {
		const { motion, direction, response } = data;
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		layerList.restore(operation, response as { type: string; [k: string]: unknown });
	};
	History.processors['animation-layer-create'] =
		History.processors['animation-layer-delete'] =
		History.processors['animation-layer-remove'] =
			(operation: string, data: AnimationHistoryLayerOperation) => {
				const { motion, direction, response } = data;
				Animation.contextLoaded = false;
				Animation.setMotion!(motion);
				Animation.setDirection!(direction);
				layerList.restore(operation, response as { type: string; [k: string]: unknown });
			};
	History.processors['animation-layer-hidden'] = (
		operation: string,
		data: AnimationHistoryLayerState
	) => {
		const { motion, direction, item, oldValues, newValue } = data;
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		if (operation === 'undo') {
			layerList.restoreRecursiveStates!(item, 'hidden', oldValues as unknown[]);
		} else {
			layerList.setRecursiveStates!(item, 'hidden', newValue as boolean);
		}
		layerList.update();
		Animation.requestRendering!();
		Animation.planToSave!();
	};
	History.processors['animation-layer-locked'] = (
		operation: string,
		data: AnimationHistoryLayerState
	) => {
		const { motion, direction, item, oldValues, newValue } = data;
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		if (operation === 'undo') {
			layerList.restoreRecursiveStates!(item, 'locked', oldValues as unknown[]);
		} else {
			layerList.setRecursiveStates!(item, 'locked', newValue as boolean);
		}
		layerList.update();
		Animation.planToSave!();
	};
	History.processors['animation-layer-shift'] = (
		operation: string,
		data: AnimationHistoryLayerShift
	) => {
		const { motion, direction, layer, shiftX, shiftY } = data;
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		if (operation === 'undo') {
			Animation.shiftLayerPosition!(layer, -shiftX, -shiftY);
		} else {
			Animation.shiftLayerPosition!(layer, shiftX, shiftY);
		}
		layerList.select(layer);
		layerList.expandToSelection(false);
		layerList.update();
		layerList.scrollToSelection();
		Animation.planToSave!();
	};
	History.processors['animation-frames-change'] = (
		operation: string,
		data: AnimationHistoryFrames
	) => {
		const { motion, direction, changes, sMarquee, dMarquee } = data;
		for (const change of changes) {
			const { layer, frames } = change;
			change.frames = layer.frames;
			layer.frames = frames;
		}
		const { layer, x, length } = operation === 'undo' ? sMarquee : dMarquee;
		Animation.outerTimelineList.restoreMotionAndLayer!(motion, direction, layer);
		Animation.player.index = x;
		Animation.unselectMarquee!();
		Animation.updateTimeline!();
		const y = Animation.getLayerIndex!(layer);
		Animation.selectMarquee!(x, y, length, x);
		Animation.scrollToMarquee!(false);
		Animation.planToSave!();
	};
	History.processors['animation-easing-change'] = (
		_operation: string,
		data: AnimationHistoryEasing
	) => {
		const { motion, direction, target, easingId } = data;
		data.easingId = target.easingId!;
		target.easingId = easingId;
		if (Curve.target === target) {
			write(Curve.list, easingId);
		}
		Curve.updateTimeline!(target);
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		Animation.selectFrame!(target);
		Animation.updateFrameContexts!();
		Animation.requestRendering!();
		Animation.planToSave!();
	};
	History.processors['animation-target-shift'] = (
		_operation: string,
		data: AnimationHistoryTargetShift
	) => {
		const { editor, motion, direction, target, x, y } = data;
		data.x = target.x;
		data.y = target.y;
		target.x = x;
		target.y = y;
		if (editor.target === target) {
			write(editor, { x, y });
		}
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		Animation.selectFrame!(target);
		Animation.updateFrameContexts!();
		Animation.requestRendering!();
		Animation.planToSave!();
	};
	History.processors['animation-target-resize'] = (
		_operation: string,
		data: AnimationHistoryTargetResize
	) => {
		const { editor, motion, direction, target, scaleX, scaleY } = data;
		data.scaleX = target.scaleX;
		data.scaleY = target.scaleY;
		target.scaleX = scaleX;
		target.scaleY = scaleY;
		if (editor.target === target) {
			write(editor, { scaleX, scaleY });
		}
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		Animation.selectFrame!(target);
		Animation.updateFrameContexts!();
		Animation.requestRendering!();
		Animation.planToSave!();
	};
	History.processors['animation-target-rotate'] = (
		_operation: string,
		data: AnimationHistoryTargetRotate
	) => {
		const { editor, motion, direction, target, rotation } = data;
		data.rotation = target.rotation;
		target.rotation = rotation;
		if (editor.target === target) {
			write(editor, { rotation });
		}
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		Animation.selectFrame!(target);
		Animation.updateFrameContexts!();
		Animation.requestRendering!();
		Animation.planToSave!();
	};
	History.processors['animation-target-index'] = (
		_operation: string,
		data: AnimationHistoryTargetIndex
	) => {
		const { motion, direction, target, hindex, vindex } = data;
		data.hindex = target.spriteX;
		data.vindex = target.spriteY;
		target.spriteX = hindex;
		target.spriteY = vindex;
		Animation.setMotion!(motion);
		Animation.setDirection!(direction);
		Animation.selectFrame!(target);
		Animation.requestRendering!();
		if (Sprite.state !== 'closed') {
			Sprite.marquee.select(hindex, vindex, 1, 1);
			Sprite.updateTargetInfo();
		}
		Animation.planToSave!();
	};

	window.addEventListener('themechange', this.themechange);
	window.addEventListener('datachange', this.datachange);
	window.addEventListener('enumchange', this.enumchange);
	window.addEventListener('keydown', this.keydown);
	on(this.page, 'resize', this.windowResize);
	on(GL.canvas, 'webglcontextrestored', this.webglRestored);
	on(this.screen, 'userscroll', this.screenUserscroll);
	on(this.screen, 'blur', this.screenBlur);
	on(this.marquee, 'pointermove', this.marqueePointermove);
	on(this.marquee, 'pointerleave', this.marqueePointerleave);
	on(this.searcher, 'input', this.searcherInput);
	on(this.searcher, 'compositionend', this.searcherInput);
	on(list, 'keydown', this.listKeydown);
	on(list, 'pointerdown', this.listPointerdown);
	on(elementDataOf<{ page?: HTMLElement | null }>(list).page, 'resize', this.listPageResize);
	on(this.timeline, 'resize', this.timelinePageResize);
	on(this.layerList, 'scroll', this.layerListScroll);
	on(this.layerList, 'keydown', this.layerListKeydown, { capture: true });
	on(this.layerList, 'pointerdown', this.layerListPointerdown);
	on(this.outerTimelineList, 'keydown', this.outerTimelineListKeydown);
	on(this.outerTimelineList, 'scroll', this.outerTimelineListScroll);
	on(this.outerTimelineList, 'blur', this.outerTimelineListBlur);
	on(this.outerTimelineList, 'pointerdown', this.outerTimelineListPointerdown);
	on(this.innerTimelineList, 'pointermove', this.innerTimelineListPointermove);
	on(this.innerTimelineList, 'pointerleave', this.innerTimelineListPointerleave);
	on(this.innerTimelineList, 'dblclick', this.innerTimelineListDblclick);

	Curve.initialize!();
};
