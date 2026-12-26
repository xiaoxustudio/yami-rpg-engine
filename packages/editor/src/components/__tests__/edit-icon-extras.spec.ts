import { describe, expect, it } from 'vitest';
import { treeListOf } from '@app/components/tree-list.ts';

/** 列表方法在句柄上（元素只作 DOM）；两参都吃，迁桥后无需再改。 */
const api = (target: unknown) => (treeListOf(target) ?? (target as ReturnType<typeof treeListOf>))!;
import { h, type VNode } from 'vue';
import { mount } from '@vue/test-utils';
import TreeList from '@app/components/common/TreeList.vue';
import { treeRowElement } from '@open-yami/ui-kit';

interface ExtrasListEl extends HTMLElement {
	bind: (fn: () => unknown[]) => void;
	update: () => void;
}

interface ItemLike {
	id: string;
	name: string;
	enabled?: boolean;
	element?: HTMLElement;
	children: ItemLike[];
}

const mockHeight = (el: HTMLElement): void => {
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true });
};

const nodeClass = (item: unknown) => {
	const node = item as ItemLike;
	return {
		add: ['plugin-item', ...(node.enabled === false ? ['weak'] : [])],
		remove: ['weak']
	};
};

const nodeExtras = (item: unknown): VNode[] => {
	const node = item as ItemLike;
	return [
		h(
			'div',
			{
				class: 'box script-edit-button plugin-item-button',
				onPointerdown: (event: PointerEvent) => {
					if (event.button !== 0 || !node.id) return;
				}
			},
			'\uf044'
		)
	];
};

describe('plugin/custom-command 编辑按钮渲染（createEditIcon Vue 化回归）', () => {
	it('节点渲染 script-edit-button 且 plugin-item/weak class 生效', async () => {
		const wrapper = mount(TreeList, {
			props: { id: 'edit-icon-test', nodeExtras, nodeClass },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		const el = wrapper.element as unknown as ExtrasListEl;
		mockHeight(el);
		const data: ItemLike[] = [{ id: 'p1', name: 'Plugin A', enabled: false, children: [] }];
		api(el).bind(() => data);
		api(el).update();
		await wrapper.vm.$nextTick();
		const itemEl = treeRowElement(data[0]) as HTMLElement | undefined;
		expect(itemEl?.classList.contains('plugin-item')).toBe(true);
		expect(itemEl?.classList.contains('weak')).toBe(true);
		const btn = itemEl?.querySelector('.script-edit-button');
		expect(btn).toBeTruthy();
		expect(btn?.classList.contains('box')).toBe(true);
		expect(btn?.classList.contains('plugin-item-button')).toBe(true);
		wrapper.unmount();
	});
});
