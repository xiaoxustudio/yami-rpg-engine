import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import YMKeyboardBox from '@ui-kit/components/basic/YMKeyboardBox/YMKeyboardBox.vue';
type KeyboardBoxApi = InstanceType<typeof YMKeyboardBox>;

type KeyboardBoxVm = Pick<
	KeyboardBoxApi,
	'write' | 'read' | 'inputCode' | 'getFocus' | 'enable' | 'disable' | 'on'
>;

describe('YMKeyboardBox', () => {
	it('read/write roundtrip', () => {
		const wrapper = mount(YMKeyboardBox);
		const vm = wrapper.vm as unknown as KeyboardBoxVm;
		vm.write(65);
		expect(vm.read()).toBe(65);
		expect((wrapper.find('input').element as HTMLInputElement).value).toBe('65');
	});

	it('inputCode dispatches input event with value', async () => {
		const wrapper = mount(YMKeyboardBox);
		const vm = wrapper.vm as unknown as KeyboardBoxVm;
		const events: unknown[] = [];
		vm.on('input', (e: Event) => events.push((e as Event & { value: unknown }).value));
		vm.inputCode(42);
		await wrapper.vm.$nextTick();
		expect(events).toEqual([42]);
		expect(vm.read()).toBe(42);
	});

	it('backspace clears value to 0 and empties input', async () => {
		const wrapper = mount(YMKeyboardBox);
		const vm = wrapper.vm as unknown as KeyboardBoxVm;
		vm.write(65);
		const input = wrapper.find('input');
		await input.trigger('keydown', { code: 'Backspace' });
		expect(vm.read()).toBe(0);
		expect((input.element as HTMLInputElement).value).toBe('');
	});

	it('keydown shows pretty key name (KeyA -> A)', async () => {
		const wrapper = mount(YMKeyboardBox);
		const input = wrapper.find('input');
		await input.trigger('keydown', { code: 'KeyA', keyCode: 65 });
		expect((input.element as HTMLInputElement).value).toBe('A');
	});

	it('keydown shows pretty key name (ArrowUp -> Up)', async () => {
		const wrapper = mount(YMKeyboardBox);
		const input = wrapper.find('input');
		await input.trigger('keydown', { code: 'ArrowUp', keyCode: 38 });
		expect((input.element as HTMLInputElement).value).toBe('Up');
	});

	it('disable hides children and adds class', async () => {
		const wrapper = mount(YMKeyboardBox);
		const vm = wrapper.vm as unknown as KeyboardBoxVm;
		vm.disable();
		await wrapper.vm.$nextTick();
		expect(wrapper.classes()).toContain('disabled');
		expect((wrapper.find('input').element as HTMLElement).style.display).toBe('none');
		vm.enable();
		await wrapper.vm.$nextTick();
		expect(wrapper.classes()).not.toContain('disabled');
	});

	it('exposes the API on the component instance, root keeps only element data', () => {
		const wrapper = mount(YMKeyboardBox);
		const vm = wrapper.vm as unknown as KeyboardBoxVm;
		expect(typeof vm.read).toBe('function');
		expect(typeof vm.write).toBe('function');
		expect(typeof vm.getFocus).toBe('function');
		const el = wrapper.element as unknown as HTMLElement & { input?: HTMLInputElement };
		expect(el.input!.tagName).toBe('INPUT');
		expect(typeof (el as unknown as Record<string, unknown>).read).toBe('undefined');
	});

	it('on(focus) enables focus event forwarding', async () => {
		const wrapper = mount(YMKeyboardBox);
		const vm = wrapper.vm as unknown as KeyboardBoxVm;
		const events: unknown[] = [];
		vm.on('focus', () => events.push(1));
		const input = wrapper.find('input');
		await input.trigger('focus');
		await wrapper.vm.$nextTick();
		expect(events).toHaveLength(1);
	});
});
