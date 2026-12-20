import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import YMColorBox from '@ui-kit/components/basic/YMColorBox/YMColorBox.vue';

type ColorBoxVm = {
	read(): string;
	write(color: string): void;
	input(color: string): void;
	disable(): void;
	on(...args: unknown[]): void;
};
type ColorBoxRootEl = HTMLElement & { foreground: HTMLElement };

describe('YMColorBox', () => {
	it('read/write roundtrip and sets foreground color', () => {
		const wrapper = mount(YMColorBox, { props: { modelValue: 'ff0000' } });
		const vm = wrapper.vm as unknown as ColorBoxVm;
		expect(vm.read()).toBe('ff0000');
		const fg = wrapper.find('.color-box-foreground').element as HTMLElement;
		expect(fg.style.backgroundColor).toContain('255, 0, 0');
	});

	it('write with alpha channel', () => {
		const wrapper = mount(YMColorBox);
		const vm = wrapper.vm as unknown as ColorBoxVm;
		vm.write('00ff0080');
		const fg = wrapper.find('.color-box-foreground').element as HTMLElement;
		expect(fg.style.backgroundColor).toContain('0, 255, 0');
	});

	it('input emits input and change events', async () => {
		const wrapper = mount(YMColorBox);
		const vm = wrapper.vm as unknown as ColorBoxVm;
		const el = wrapper.element as unknown as HTMLElement;
		const changes: unknown[] = [];
		el.addEventListener('change', () => changes.push(1));
		vm.input('00ff00');
		await wrapper.vm.$nextTick();
		expect(changes).toHaveLength(1);
		expect(wrapper.emitted('input')![0]).toEqual(['00ff00']);
	});

	it('opens builtin popup on click', async () => {
		const wrapper = mount(YMColorBox, { props: { modelValue: 'ff0000' } });
		await wrapper.trigger('click');
		expect(wrapper.find('.color-popup').exists()).toBe(true);
		const input = wrapper.find('input[type=color]');
		expect(input.exists()).toBe(true);
		expect((input.element as HTMLInputElement).value).toBe('#ff0000');
	});

	it('picks color from native input', async () => {
		const wrapper = mount(YMColorBox, { props: { modelValue: 'ff0000' } });
		await wrapper.trigger('click');
		const input = wrapper.find('input[type=color]');
		await input.setValue('#00ff00');
		expect((wrapper.vm as unknown as ColorBoxVm).read()).toBe('00ff00ff');
		expect(wrapper.find('.color-popup').exists()).toBe(false);
	});

	it('emits open event when popup disabled', async () => {
		const wrapper = mount(YMColorBox, { props: { popup: false } });
		await wrapper.trigger('click');
		expect(wrapper.emitted('open')).toHaveLength(1);
		expect(wrapper.find('.color-popup').exists()).toBe(false);
	});

	it('exposes the API on the component instance, root keeps only element data', () => {
		const wrapper = mount(YMColorBox, { props: { modelValue: 'ff0000' } });
		const vm = wrapper.vm as unknown as Record<string, (...args: never[]) => unknown>;
		expect(typeof vm.read).toBe('function');
		expect(typeof vm.write).toBe('function');
		expect(typeof vm.on).toBe('function');
		const el = wrapper.element as unknown as ColorBoxRootEl;
		expect(el.querySelector('.color-box-foreground')?.tagName).toBe('DIV');
		expect(typeof (el as unknown as Record<string, unknown>).read).toBe('undefined');
	});

	it('disable adds disabled class', () => {
		const wrapper = mount(YMColorBox);
		const vm = wrapper.vm as unknown as Record<string, (...args: never[]) => unknown>;
		vm.disable();
		expect(wrapper.classes()).toContain('disabled');
	});
});
