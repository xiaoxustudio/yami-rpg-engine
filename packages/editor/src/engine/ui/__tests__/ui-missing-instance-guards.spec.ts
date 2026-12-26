import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTreeListHandle, treeListHandleOf } from '@open-yami/ui-kit';
import { setUiNode } from '@app/composables/ui-nodes';
import { getUIStore } from '@app/stores/ui';
import { UIEngine } from '../ui-engine';
import { uiTransformMembers } from '../ui-transform';
import type { UIShape } from '../ui-singleton';

describe('UI 目标节点没有实例时：渲染与删除都不能崩', () => {
	afterEach(() => {
		getUIStore().target = null;
		getUIStore().nodes = null;
		vi.restoreAllMocks();
	});

	it('deleteElement 遇到没有主实例的节点直接跳过（撤销创建不再抛 remove）', () => {
		const node = { class: 'image', name: 'I', children: [] };
		expect(() =>
			uiTransformMembers.deleteElement!.call({} as UIShape, node as never)
		).not.toThrow();
		const remove = vi.fn();
		const destroy = vi.fn();
		uiTransformMembers.deleteElement!.call(
			{} as UIShape,
			{
				class: 'image',
				name: 'I',
				children: [],
				instance: { remove, destroy }
			} as never
		);
		expect(remove).toHaveBeenCalledOnce();
		expect(destroy).toHaveBeenCalledOnce();
	});

	it('选中节点没有主实例时每帧渲染入口全部空转', () => {
		const store = getUIStore();
		store.target = { class: 'image', name: 'I', children: [] } as never;
		const self = {
			scale: 1,
			scaleX: 1,
			scaleY: 1,
			controlPoints: {
				rotate: {
					TL: { x: 0, y: 0 },
					TR: { x: 0, y: 0 },
					BL: { x: 0, y: 0 },
					BR: { x: 0, y: 0 }
				},
				resize: {
					T: { x: 0, y: 0 },
					L: { x: 0, y: 0 },
					R: { x: 0, y: 0 },
					B: { x: 0, y: 0 },
					TL: { x: 0, y: 0 },
					TR: { x: 0, y: 0 },
					BL: { x: 0, y: 0 },
					BR: { x: 0, y: 0 }
				}
			},
			controlPointRotation: 0,
			controlPointTexture: {},
			hover: { class: 'image', name: 'H', children: [] }
		} as unknown as UIShape;
		expect(() => UIEngine.updateControlPoints!.call(self)).not.toThrow();
		expect(() => UIEngine.drawCoordinateAxes!.call(self)).not.toThrow();
		expect(() => UIEngine.drawHoverWireframe!.call(self)).not.toThrow();
		expect(() => UIEngine.drawTargetWireframe!.call(self)).not.toThrow();
		expect(() => UIEngine.drawTargetAnchor!.call(self)).not.toThrow();
		expect(() => UIEngine.drawControlPoints!.call(self)).not.toThrow();
	});

	it('updateTarget 清掉已失去主实例的 target（否则每帧都在画它）', () => {
		const store = getUIStore();
		const element = document.createElement('div');
		document.body.appendChild(element);
		setUiNode('list', element);
		const list = treeListHandleOf(element) ?? createTreeListHandle(element);
		list.bind(() => store.nodes);
		const stale = { class: 'image', name: 'I', children: [] } as never;
		store.nodes = [stale];
		list.select(stale);
		store.target = stale;
		const setTarget = vi.fn();
		const self = { setTarget, updateTargetItem: vi.fn() } as unknown as UIShape;
		uiTransformMembers.updateTarget!.call(self);
		expect(setTarget).toHaveBeenCalledWith(null);
	});
});
