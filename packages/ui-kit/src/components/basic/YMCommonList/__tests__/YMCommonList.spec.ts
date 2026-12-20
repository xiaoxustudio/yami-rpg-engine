import { describe, expect, it, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMCommonList from '@ui-kit/components/basic/YMCommonList/YMCommonList.vue';

interface CommonListTestApi {
	[k: string]: unknown;
	read: () => unknown;
	write: (v: unknown) => void;
	reload: () => HTMLElement;
	appendItem: (item: { value: unknown; text: string; count?: number; comment?: boolean }) => void;
	update: () => void;
	resize: () => void;
	unselect: () => void;
	selectRelative: (dir: string) => void;
	select: (index: number) => void;
	clear: () => void;
	on: (name: string, cb: (e: Event & { value: unknown }) => void) => void;
}

describe('YMCommonList', () => {
	let wrapper: ReturnType<typeof mount>;

	beforeEach(() => {
		wrapper = mount(YMCommonList);
		Object.defineProperty(wrapper.element, 'clientHeight', { value: 100, configurable: true });
	});

	it('appends items and reads selection', async () => {
		const vm = wrapper.vm as unknown as CommonListTestApi;
		vm.appendItem({ value: 'a', text: 'a' });
		vm.appendItem({ value: 'b', text: 'b' });
		vm.update();
		vm.write('a');
		await nextTick();
		expect(vm.read()).toBe('a');
		expect(wrapper.find('.common-item').classes()).toContain('selected');
	});

	it('write emits write event with value', () => {
		const vm = wrapper.vm as unknown as CommonListTestApi;
		const events: unknown[] = [];
		vm.on('write', (e: Event & { value: unknown }) => events.push(e.value));
		vm.appendItem({ value: 'x', text: 'x' });
		vm.update();
		vm.write('x');
		expect(events).toEqual(['x']);
	});

	it('unselect clears selection', () => {
		const vm = wrapper.vm as unknown as CommonListTestApi;
		vm.appendItem({ value: 'a', text: 'a' });
		vm.update();
		vm.write('a');
		vm.unselect();
		expect(vm.read()).toBeUndefined();
	});

	it('selectRelative moves selection', () => {
		const vm = wrapper.vm as unknown as CommonListTestApi;
		vm.appendItem({ value: 'a', text: 'a' });
		vm.appendItem({ value: 'b', text: 'b' });
		vm.appendItem({ value: 'c', text: 'c' });
		vm.update();
		vm.write('a');
		vm.selectRelative('down');
		expect(vm.read()).toBe('b');
		vm.selectRelative('down');
		expect(vm.read()).toBe('c');
		vm.selectRelative('up');
		expect(vm.read()).toBe('b');
	});

	it('clear empties the list', async () => {
		const vm = wrapper.vm as unknown as CommonListTestApi;
		vm.appendItem({ value: 'a', text: 'a' });
		vm.update();
		vm.clear();
		await nextTick();
		expect(vm.read()).toBeUndefined();
		expect(wrapper.element.children.length).toBe(0);
	});

	it('能力只在组件实例上，元素上不再挂方法', () => {
		const el = wrapper.element as unknown as Record<string, unknown>;
		expect(el.read).toBeUndefined();
		expect(el.write).toBeUndefined();
		expect(el.reload).toBeUndefined();
		expect(el.appendItem).toBeUndefined();
		expect(el.clear).toBeUndefined();
		expect(el.on).toBeUndefined();

		const vm = wrapper.vm as unknown as CommonListTestApi;
		expect(typeof vm.read).toBe('function');
		expect(typeof vm.write).toBe('function');
		expect(typeof vm.reload).toBe('function');
		expect(typeof vm.appendItem).toBe('function');
		expect(typeof vm.clear).toBe('function');
		expect(typeof vm.on).toBe('function');
		expect(vm.reload()).toBe(wrapper.element);
	});

	it('keyboard selectRelative via ArrowDown', async () => {
		const vm = wrapper.vm as unknown as CommonListTestApi;
		vm.appendItem({ value: 'a', text: 'a' });
		vm.appendItem({ value: 'b', text: 'b' });
		vm.update();
		await wrapper.trigger('keydown', { code: 'ArrowDown' });
		expect(vm.read()).toBe('a');
		await wrapper.trigger('keydown', { code: 'ArrowDown' });
		expect(vm.read()).toBe('b');
	});
});
