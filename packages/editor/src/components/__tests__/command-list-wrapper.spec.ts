import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { setElementApi } from '@yami/ui-kit';
import CommandList from '../common/CommandList.vue';

/**
 * 包装层转发的优先级：**元素原型方法**（`createCommandListApi` 用 setPrototypeOf 装到元素上）
 * → 旁表 api 兜底。实例 expose 只有 `root`，直接调实例方法会静默 no-op，
 * 事件编辑器「执行内容」空白就是那条路径。
 */
const mountWithRoot = (root: HTMLElement) => {
	const stub = defineComponent({
		setup(_props, { expose }) {
			expose({ root });
			return () => h('div', { id: 'ym-command-list-stub' });
		}
	});
	const wrapper = mount(CommandList, { global: { stubs: { YMCommandList: stub } } });
	return wrapper.vm as never as {
		root: HTMLElement | null;
		write: (data: unknown) => void;
		read: () => unknown;
		resize: () => void;
	};
};

describe('CommandList 包装层', () => {
	it('优先调用元素上的方法（协议：能力装在元素原型上）', () => {
		const root = document.createElement('div');
		const calls: unknown[] = [];
		const el = root as HTMLElement & { write?: (data: unknown) => void; resize?: () => void };
		el.write = (data: unknown) => {
			calls.push(data);
		};
		let resized = 0;
		el.resize = () => {
			resized++;
		};
		const vm = mountWithRoot(root);

		expect(vm.root).toBe(root);
		vm.write([{ id: 1 }]);
		vm.resize();
		expect(calls).toEqual([[{ id: 1 }]]);
		expect(resized).toBe(1);
	});

	it('元素上没有该方法时退回旁表 api', () => {
		const root = document.createElement('div');
		const write = vi.fn();
		const read = vi.fn(() => [{ id: 2 }]);
		setElementApi(root, { write, read });
		const vm = mountWithRoot(root);

		vm.write([{ id: 2 }]);
		expect(write).toHaveBeenCalledWith([{ id: 2 }]);
		expect(vm.read()).toEqual([{ id: 2 }]);
	});
});
