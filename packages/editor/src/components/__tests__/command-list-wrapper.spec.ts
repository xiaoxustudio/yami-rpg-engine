import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import CommandList from '../common/CommandList.vue';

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
});
