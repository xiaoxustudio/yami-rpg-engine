import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMTreeList from '@ui-kit/components/basic/YMTreeList/YMTreeList.vue';
import { treeListHandleOf } from '@ui-kit/components/basic/YMTreeList/tree-api';

interface Item {
	id: string;
	name: string;
	class: string;
	children?: Item[];
}

const mockHeight = (el: HTMLElement): void => {
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true });
};

/**
 * 窗口卸载 / HMR 替换根元素后，列表元素脱离文档，Vue 的渲染容器随即失效。
 * 继续推 rows 会触发 patch，最终在 insertBefore(null) 处抛错（关窗后点开变量等场景）。
 * 元素首次进入文档后一旦脱离，就应停止推渲染。
 */
describe('YMTreeList 脱离文档后的更新保护', () => {
	it('曾经挂载过、随后被移出文档：update 不再推进渲染行', async () => {
		const wrapper = mount(YMTreeList, { attachTo: document.body });
		const el = wrapper.element as HTMLElement;
		mockHeight(el);
		const handle = treeListHandleOf(el)!;
		let data: Item[] = [{ id: 'a', name: 'A', class: 'variable' }];

		handle.bind(() => data);
		handle.update();
		await nextTick();
		const rendered = handle.renderState?.rows.value.length ?? 0;
		expect(rendered).toBeGreaterThan(0);

		el.remove();
		data = [
			{ id: 'a', name: 'A', class: 'variable' },
			{ id: 'b', name: 'B', class: 'variable' }
		];
		handle.update();
		await nextTick();

		expect(handle.renderState?.rows.value.length).toBe(rendered);
		wrapper.unmount();
	});

	it('组件卸载后继续 update 不抛 insertBefore（窗口已销毁的旧句柄）', async () => {
		const wrapper = mount(YMTreeList, { attachTo: document.body });
		const el = wrapper.element as HTMLElement;
		mockHeight(el);
		const handle = treeListHandleOf(el)!;
		handle.bind(() => [{ id: 'a', name: 'A', class: 'variable' }]);
		handle.update();
		await nextTick();

		wrapper.unmount();
		expect(() => {
			handle.bind(() => [
				{ id: 'a', name: 'A', class: 'variable' },
				{ id: 'b', name: 'B', class: 'variable' }
			]);
			handle.update();
		}).not.toThrow();
		await nextTick();
	});
});
