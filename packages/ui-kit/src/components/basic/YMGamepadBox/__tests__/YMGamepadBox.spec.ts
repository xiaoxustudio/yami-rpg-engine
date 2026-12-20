import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import YMGamepadBox from '@ui-kit/components/basic/YMGamepadBox/YMGamepadBox.vue';

interface GamepadBoxElement extends HTMLElement {
	[k: string]: unknown;
	read: () => unknown;
	write: (v: number) => void;
	getFocus: () => void;
	enable: () => void;
	disable: () => void;
}

describe('YMGamepadBox', () => {
	it('read/write roundtrip with button name', () => {
		const wrapper = mount(YMGamepadBox);
		const vm = wrapper.vm as unknown as GamepadBoxElement;
		vm.write(0);
		expect(vm.read()).toBe(0);
		expect((wrapper.find('input').element as HTMLInputElement).value).toBe('A');
		vm.write(15);
		expect((wrapper.find('input').element as HTMLInputElement).value).toBe('Right');
	});

	it('write(-1) clears the input', () => {
		const wrapper = mount(YMGamepadBox);
		const vm = wrapper.vm as unknown as GamepadBoxElement;
		vm.write(3);
		vm.write(-1);
		expect((wrapper.find('input').element as HTMLInputElement).value).toBe('');
	});

	it('backspace key clears and dispatches change', async () => {
		const wrapper = mount(YMGamepadBox);
		const vm = wrapper.vm as unknown as GamepadBoxElement;
		vm.write(2);
		const el = wrapper.element as unknown as GamepadBoxElement;
		const events: unknown[] = [];
		el.addEventListener('change', () => events.push(1));
		await wrapper.find('input').trigger('keydown', { code: 'Backspace' });
		expect(vm.read()).toBe(-1);
		expect(events).toHaveLength(1);
	});

	it('disable hides children and adds class', () => {
		const wrapper = mount(YMGamepadBox);
		const vm = wrapper.vm as unknown as GamepadBoxElement;
		vm.disable();
		expect(wrapper.classes()).toContain('disabled');
		vm.enable();
		expect(wrapper.classes()).not.toContain('disabled');
	});

	it('exposes the API on the component instance, not on the root element', () => {
		const wrapper = mount(YMGamepadBox);
		const vm = wrapper.vm as unknown as GamepadBoxElement;
		expect(typeof vm.read).toBe('function');
		expect(typeof vm.write).toBe('function');
		expect(typeof vm.getFocus).toBe('function');
		const el = wrapper.element as unknown as Record<string, unknown>;
		expect(el.read).toBeUndefined();
	});

	it('unmount 时清掉 focus 启动的轮询 interval', async () => {
		vi.useFakeTimers();
		try {
			const wrapper = mount(YMGamepadBox);
			await wrapper.find('input').trigger('focus');
			// inputFocus 启动了一个 setInterval 轮询手柄状态
			expect(vi.getTimerCount()).toBe(1);
			wrapper.unmount();
			// onUnmounted → inputBlur → clearInterval，卸载后不残留定时器
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});
});
