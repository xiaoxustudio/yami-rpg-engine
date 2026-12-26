import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { YMCheckBox, YMColorBox, YMSelectBox, YMSliderBox } from '@open-yami/ui-kit';
import TextBox from '@app/components/common/TextBox.vue';
import SliderBox from '@app/components/common/SliderBox.vue';
import RadioBox from '@app/components/common/RadioBox.vue';
import ColorBox from '@app/components/common/ColorBox.vue';
import CheckBox from '@app/components/common/CheckBox.vue';
import SelectBox from '@app/components/common/SelectBox.vue';
import { Color } from '@app/tools/color-picker-window';
import { controlApi } from '@app/__tests__/control-api';

describe('包装层输入事件转发（输入事件 Vue 化回归保护）', () => {
	it('TextBox input 转发（input 元素事件 → emit input）', async () => {
		const wrapper = mount(TextBox, {
			props: { id: 'test-tb' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		controlApi<{ write(value: string): void }>('test-tb').write('Hello');
		wrapper.find('input').element.dispatchEvent(new Event('input', { bubbles: true }));
		await wrapper.vm.$nextTick();
		const emitted = wrapper.emitted('input');
		expect(emitted).toBeTruthy();
		expect(emitted![0][0]).toBe('Hello');
		wrapper.unmount();
	});

	it('SliderBox input 转发（input 元素事件 → emit input 值）', async () => {
		const wrapper = mount(SliderBox, {
			props: { id: 'test-sl', min: '0', max: '4' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		controlApi<{ write(value: number): void }>('test-sl').write(3);
		wrapper.find('input').element.dispatchEvent(new Event('input', { bubbles: true }));
		await wrapper.vm.$nextTick();
		const emitted = wrapper.emitted('input');
		expect(emitted).toBeTruthy();
		expect(emitted![0][0]).toBe(3);
		wrapper.unmount();
	});

	it('SliderBox input 由 YMSliderBox Vue 事件转发', async () => {
		const wrapper = mount(SliderBox, {
			props: { id: 'test-sl-vue', modelValue: 1, min: '0', max: '4' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		wrapper.findComponent(YMSliderBox).vm.$emit('input', 3);
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('update:modelValue')?.[0][0]).toBe(3);
		expect(wrapper.emitted('input')?.[0][0]).toBe(3);
		wrapper.unmount();
	});

	it('SliderBox 先更新 v-model 再触发 input 回调', async () => {
		const seen: number[] = [];
		const Host = defineComponent({
			setup() {
				const value = ref(1);
				return () =>
					h(SliderBox, {
						id: 'test-sl-order',
						modelValue: value.value,
						'onUpdate:modelValue': (next: number) => {
							value.value = next;
						},
						onInput: () => {
							seen.push(value.value);
						}
					});
			}
		});
		const wrapper = mount(Host, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		wrapper.findComponent(YMSliderBox).vm.$emit('input', 4);
		await wrapper.vm.$nextTick();
		expect(seen).toEqual([4]);
		wrapper.unmount();
	});

	it('SliderBox focus/blur 从内部 input 转发到根元素与 Vue emit', async () => {
		const wrapper = mount(SliderBox, {
			props: { id: 'test-sl-focus' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		const root = document.getElementById('test-sl-focus')!;
		const rootFocus = vi.fn();
		const rootBlur = vi.fn();
		root.addEventListener('focus', rootFocus);
		root.addEventListener('blur', rootBlur);
		const input = root.querySelector('input')!;
		input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		await wrapper.vm.$nextTick();
		expect(document.activeElement).toBe(input);
		expect(rootFocus).toHaveBeenCalledTimes(1);
		expect(wrapper.emitted('focus')).toBeTruthy();
		input.blur();
		await wrapper.vm.$nextTick();
		expect(rootBlur).toHaveBeenCalledTimes(1);
		expect(wrapper.emitted('blur')).toBeTruthy();
		wrapper.unmount();
	});

	it('ColorBox input 转发（YMColorBox Vue 事件 → emit input/update）', async () => {
		const wrapper = mount(ColorBox, {
			props: { id: 'test-color', modelValue: '000000ff' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		wrapper.findComponent(YMColorBox).vm.$emit('input', '112233ff');
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('input')?.[0][0]).toBe('112233ff');
		expect(wrapper.emitted('update:modelValue')?.[0][0]).toBe('112233ff');
		wrapper.unmount();
	});

	it('ColorBox 取色回调经组件 API 写回并 emit', async () => {
		const openSpy = vi.spyOn(Color, 'open').mockImplementation(() => undefined);
		const wrapper = mount(ColorBox, {
			props: { id: 'test-color-open', modelValue: '000000ff' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		document.getElementById('test-color-open')!.click();
		await wrapper.vm.$nextTick();
		expect(openSpy).toHaveBeenCalledTimes(1);
		const target = openSpy.mock.calls[0][0] as { read(): string; input(value: string): void };
		expect(target.read()).toBe('000000ff');
		target.input('abcdef12');
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('abcdef12');
		expect(wrapper.emitted('input')?.at(-1)?.[0]).toBe('abcdef12');
		openSpy.mockRestore();
		wrapper.unmount();
	});

	it('CheckBox input/change 由 YMCheckBox Vue 事件转发', async () => {
		const wrapper = mount(CheckBox, {
			props: { id: 'test-cb', modelValue: false },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		wrapper.findComponent(YMCheckBox).vm.$emit('update:modelValue', true);
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('input')?.[0][0]).toBe(true);
		expect(wrapper.emitted('update:modelValue')?.[0][0]).toBe(true);
		expect(wrapper.emitted('change')?.[0][0]).toBe(true);
		expect(controlApi<{ read(): boolean }>('test-cb').read()).toBe(true);
		wrapper.unmount();
	});

	it('SelectBox input 由 YMSelectBox Vue 事件转发', async () => {
		const wrapper = mount(SelectBox, {
			props: {
				id: 'test-sb',
				modelValue: 'a',
				items: [
					{ name: 'A', value: 'a' },
					{ name: 'B', value: 'b' }
				]
			},
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		wrapper.findComponent(YMSelectBox).vm.$emit('input', 'b');
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('input')?.[0][0]).toBe('b');
		expect(wrapper.emitted('update:modelValue')?.[0][0]).toBe('b');
		wrapper.unmount();
	});

	it('RadioBox proxy input 事件转发（同组多实例均 emit——去重在窗口层）', async () => {
		const wrapper = mount(RadioBox, {
			props: { id: 'test-radio', name: 'test-group', value: 'a' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		controlApi<{ input(value: string): void }>('test-radio').input('a');
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('input')).toBeTruthy();
		wrapper.unmount();
	});

	it('RadioBox 运行期切成 disabled 后点击不再生效，切回来又生效', async () => {
		const wrapper = mount(RadioBox, {
			props: { id: 'test-radio-toggle', name: 'test-group-toggle', value: 'a' },
			attachTo: document.body
		});
		await wrapper.vm.$nextTick();
		const el = wrapper.element as HTMLElement;

		await wrapper.setProps({ disabled: true });
		await wrapper.vm.$nextTick();
		el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('input')).toBeFalsy();

		await wrapper.setProps({ disabled: false });
		await wrapper.vm.$nextTick();
		el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		await wrapper.vm.$nextTick();
		expect(wrapper.emitted('input')).toBeTruthy();
		wrapper.unmount();
	});
});
