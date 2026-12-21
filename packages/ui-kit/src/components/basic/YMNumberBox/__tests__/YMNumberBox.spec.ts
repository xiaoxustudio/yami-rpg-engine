import { describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { mount } from '@vue/test-utils';
import YMNumberBox from '@ui-kit/components/basic/YMNumberBox/YMNumberBox.vue';
type NumberBoxApi = InstanceType<typeof YMNumberBox>;

describe('YMNumberBox', () => {
	it('read/write roundtrip with clamp', () => {
		const wrapper = mount(YMNumberBox, { props: { min: 0, max: 10, modelValue: 3 } });
		const vm = wrapper.vm as unknown as NumberBoxApi;
		expect(vm.read()).toBe(3);
		vm.write(8);
		expect(vm.read()).toBe(8);
		vm.write(99);
		expect(vm.read()).toBe(10);
	});

	it('emits change on change event', async () => {
		const wrapper = mount(YMNumberBox, { props: { min: 0, max: 100 } });
		const input = wrapper.find('input');
		await input.setValue('42');
		await input.trigger('change');
		expect(wrapper.emitted('change')![0]).toEqual([42]);
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([42]);
	});

	it('rounds to decimals', () => {
		const wrapper = mount(YMNumberBox, {
			props: { min: 0, max: 10, decimals: 2, modelValue: 1.234 }
		});
		const vm = wrapper.vm as unknown as NumberBoxApi;
		expect(vm.read()).toBe(1.23);
	});

	it('blocklist prevents invalid keys', async () => {
		const wrapper = mount(YMNumberBox);
		const input = wrapper.find('input');
		await input.trigger('keydown', { code: 'KeyA' });
		const vm = wrapper.vm as unknown as NumberBoxApi;
		expect(vm.read()).toBe(0);
	});

	it('exposes bridge functions on instance and root stays plain DOM', () => {
		const wrapper = mount(YMNumberBox);
		const vm = wrapper.vm as unknown as {
			read(): number;
			write(value: unknown): void;
			input?: HTMLInputElement | null;
			setDecimals(v: number): void;
			getDecimals(): number;
		};
		const el = wrapper.element as unknown as Record<string, unknown>;
		expect(typeof vm.read).toBe('function');
		expect(typeof vm.write).toBe('function');
		expect(vm.input!.tagName).toBe('INPUT');
		expect(typeof el.read).toBe('undefined');
		expect(el.input).toBeUndefined();
		expect(el.decimals).toBeUndefined();
		vm.setDecimals(3);
		expect(vm.getDecimals()).toBe(3);
	});

	it('wheel on focused input steps value without bubbling to parent', () => {
		const wrapper = mount(YMNumberBox, {
			props: { min: 0, max: 10, modelValue: 5 },
			attachTo: document.body
		});
		const input = wrapper.find('input').element as HTMLInputElement;
		input.focus();
		let parentWheels = 0;
		wrapper.element.addEventListener('wheel', () => parentWheels++);
		const event = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
		const notCanceled = input.dispatchEvent(event);
		expect(notCanceled).toBe(false);
		expect(event.defaultPrevented).toBe(true);
		expect(input.value).toBe('6');
		expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([6]);
		expect(parentWheels).toBe(0);
		wrapper.unmount();
	});

	it('wheel on unfocused input does not change value or block scrolling', () => {
		const wrapper = mount(YMNumberBox, {
			props: { min: 0, max: 10, modelValue: 5 },
			attachTo: document.body
		});
		const input = wrapper.find('input').element as HTMLInputElement;
		const event = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
		const notCanceled = input.dispatchEvent(event);
		expect(notCanceled).toBe(true);
		expect(event.defaultPrevented).toBe(false);
		expect(input.value).toBe('5');
		wrapper.unmount();
	});

	it('disable adds disabled class', () => {
		const wrapper = mount(YMNumberBox);
		const vm = wrapper.vm as unknown as NumberBoxApi;
		vm.disable();
		expect(wrapper.classes()).toContain('disabled');
	});

	it('measures the label with computed font longhands when computed font is empty', () => {
		const context = {
			font: '',
			measureText: vi.fn(() => ({ width: 20 }))
		};
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
			context as unknown as CanvasRenderingContext2D
		);
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({
			font: '',
			fontStyle: 'normal',
			fontWeight: '400',
			fontSize: '12px',
			fontFamily: 'monospace'
		} as unknown as CSSStyleDeclaration);
		const wrapper = mount(YMNumberBox, {
			slots: { default: () => h('div', { class: 'label' }, 'std') }
		});
		expect(context.font).toBe('normal 400 12px monospace');
		expect((wrapper.find('input').element as HTMLInputElement).style.paddingLeft).toBe('28px');
		wrapper.unmount();
		vi.restoreAllMocks();
	});
});
