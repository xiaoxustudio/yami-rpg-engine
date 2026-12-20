import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMSelectList from '@ui-kit/components/basic/YMSelectList/YMSelectList.vue';
import { elementDataOf } from '@ui-kit/utils/element-data';

const makeTarget = (
	value = 'b'
): HTMLElement & {
	dataItems: { value: string; name: string; tip?: string }[];
	dataValue: string;
	input?: (v: unknown) => void;
} => {
	const target = document.createElement('div') as unknown as HTMLElement & {
		dataItems: { value: string; name: string; tip?: string }[];
		dataValue: string;
		input?: (v: unknown) => void;
	};
	target.classList.add('select-box');
	const rect = { left: 10, top: 100, bottom: 120, width: 150, height: 20 };
	Object.defineProperty(target, 'getBoundingClientRect', {
		value: () => rect,
		configurable: true
	});
	const targetData = elementDataOf<{
		dataItems: { value: string; name: string; tip?: string }[];
		dataValue: string;
	}>(target);
	targetData.dataItems = [
		{ value: 'a', name: 'Alpha' },
		{ value: 'b', name: 'Beta', tip: 'beta tip' },
		{ value: 'c', name: 'Gamma' }
	];
	targetData.dataValue = value;
	target.input = () => {};
	return target;
};

describe('YMSelectList', () => {
	it('open renders items and positions', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget());
		await nextTick();
		const el = wrapper.element;
		expect(el.classList.contains('select-list')).toBe(true);
		expect(wrapper.isVisible()).toBe(true);
		const labels = Array.from(el.querySelectorAll('.select-item')).map((n) =>
			(n as HTMLElement).textContent?.trim()
		);
		expect(labels).toEqual(['Alpha', 'Beta', 'Gamma']);
		expect(el.style.left).toBe('10px');
		expect(el.style.top).toBe('120px');
		expect(el.style.zIndex).not.toBe('');
		vm.close();
		await nextTick();
		expect(wrapper.isVisible()).toBe(false);
	});

	it('open selects current value', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget('b'));
		await nextTick();
		const items = Array.from(wrapper.element.querySelectorAll('.select-item')) as HTMLElement[];
		expect(items[1].classList.contains('selected')).toBe(true);
		expect(vm.read()).toBe('b');
		vm.close();
	});

	it('write selects matching item', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget('a'));
		await nextTick();
		vm.write('c');
		await nextTick();
		const items = Array.from(wrapper.element.querySelectorAll('.select-item')) as HTMLElement[];
		expect(items[2].classList.contains('selected')).toBe(true);
		expect(vm.read()).toBe('c');
		vm.close();
	});

	it('keyboard Enter commits value to target', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		const target = makeTarget('a');
		let inputted = null;
		target.input = (v: unknown) => (inputted = v);
		vm.open(target);
		await nextTick();
		vm.write('b');
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
		expect(inputted).toBe('b');
		await nextTick();
		expect(wrapper.isVisible()).toBe(false);
	});

	it('Escape closes', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget());
		await nextTick();
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
		await nextTick();
		expect(wrapper.isVisible()).toBe(false);
	});

	it('arrow keys navigate selection', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget('a'));
		await nextTick();
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
		expect(vm.read()).toBe('b');
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true }));
		expect(vm.read()).toBe('a');
		vm.close();
	});

	it('pointerdown on item commits and closes', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		const target = makeTarget('a');
		let inputted = null;
		target.input = (v: unknown) => (inputted = v);
		vm.open(target);
		await nextTick();
		const items = Array.from(wrapper.element.querySelectorAll('.select-item')) as HTMLElement[];
		items[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		expect(inputted).toBe('b');
		await nextTick();
		expect(wrapper.isVisible()).toBe(false);
	});

	it('external pointerdown closes', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget());
		await nextTick();
		const outside = document.createElement('div');
		document.body.appendChild(outside);
		outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		await nextTick();
		expect(wrapper.isVisible()).toBe(false);
		outside.remove();
	});

	it('createItems renders with tooltip injection', async () => {
		let tipReceived = null;
		const wrapper = mount(YMSelectList, {
			attachTo: document.body,
			props: {
				setTooltip: (el: HTMLElement, tip: string) => {
					el.title = '';
					tipReceived = tip;
				}
			}
		});
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(makeTarget());
		await nextTick();
		expect(wrapper.element.querySelector('.select-item')?.textContent?.trim()).toBe('Alpha');
		expect(tipReceived).toBe('beta tip');
		vm.close();
	});

	it('exposes api through component instance', () => {
		const wrapper = mount(YMSelectList);
		const vm = wrapper.vm as unknown as Record<string, any>;
		for (const name of ['open', 'close', 'read', 'write', 'select', 'unselect', 'reselect']) {
			expect(typeof vm[name], name).toBe('function');
		}
	});
});
