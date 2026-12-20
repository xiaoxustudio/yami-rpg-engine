import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import YMTextAreaVar from '@ui-kit/components/basic/YMTextAreaVar/YMTextAreaVar.vue';
type TextAreaVarApi = InstanceType<typeof YMTextAreaVar>;

describe('YMTextAreaVar', () => {
	it('write string stays constant and stores value', () => {
		const wrapper = mount(YMTextAreaVar, { props: { modelValue: 'line1' } });
		const vm = wrapper.vm as unknown as TextAreaVarApi;
		expect(vm.read()).toBe('line1');
		expect(wrapper.classes()).toContain('constant');
		expect(wrapper.find('textarea').exists()).toBe(true);
	});

	it('write object switches to variable mode', async () => {
		const wrapper = mount(YMTextAreaVar);
		const vm = wrapper.vm as unknown as TextAreaVarApi;
		vm.write({ type: 'local', key: 'text' });
		await wrapper.vm.$nextTick();
		expect(wrapper.classes()).toContain('variable');
		expect(wrapper.find('textarea').isVisible()).toBe(false);
		expect(vm.read()).toEqual({ type: 'local', key: 'text' });
	});

	it('switch toggles modes', async () => {
		const wrapper = mount(YMTextAreaVar, { props: { modelValue: 'a' } });
		const vm = wrapper.vm as unknown as TextAreaVarApi;
		vm.switch();
		await wrapper.vm.$nextTick();
		expect(wrapper.classes()).toContain('variable');
		vm.switch();
		await wrapper.vm.$nextTick();
		expect(wrapper.classes()).toContain('constant');
	});

	it('slash key switches mode', async () => {
		const wrapper = mount(YMTextAreaVar, { props: { modelValue: 'a' } });
		await wrapper.trigger('keydown', { code: 'Slash' });
		expect(wrapper.classes()).toContain('variable');
	});

	it('exposes bridge functions on component instance only', () => {
		const wrapper = mount(YMTextAreaVar, { props: { modelValue: 'a' } });
		const el = wrapper.element as unknown as Record<string, unknown>;
		const vm = wrapper.vm as unknown as Record<string, unknown>;
		expect(el.read).toBeUndefined();
		expect(el.write).toBeUndefined();
		expect(el.switch).toBeUndefined();
		expect(typeof vm.read).toBe('function');
		expect(typeof vm.write).toBe('function');
		expect(typeof vm.switch).toBe('function');
	});
});
