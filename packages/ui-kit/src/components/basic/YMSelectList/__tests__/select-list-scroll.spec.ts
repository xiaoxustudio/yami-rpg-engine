import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMSelectList from '@ui-kit/components/basic/YMSelectList/YMSelectList.vue';
import { elementDataOf } from '@ui-kit/utils/element-data';

describe('YMSelectList scroll to selection', () => {
	it('open scrolls the selected far item into view', async () => {
		const wrapper = mount(YMSelectList, { attachTo: document.body });
		const box = wrapper.element as HTMLElement;
		Object.defineProperty(box, 'clientHeight', { value: 100, configurable: true });
		Object.defineProperty(box, 'scrollHeight', { value: 1200, configurable: true });
		const target = document.createElement('div');
		Object.assign(target, { input: () => {} });
		Object.defineProperty(target, 'getBoundingClientRect', {
			value: () => ({ left: 0, top: 0, bottom: 20, width: 100, height: 20 }),
			configurable: true
		});
		elementDataOf<{ dataItems: Array<{ value: string; name: string }> }>(target).dataItems =
			Array.from({ length: 60 }, (_, index) => ({
				value: String(index),
				name: `Item ${index}`
			}));
		elementDataOf<{ dataValue: unknown }>(target).dataValue = '50';
		const vm = wrapper.vm as unknown as Record<string, any>;
		vm.open(target);
		await nextTick();
		await nextTick();
		expect(wrapper.find('.select-item.selected').text()).toBe('Item 50');
		expect(box.scrollTop).toBeGreaterThan(0);
		vm.close();
	});
});
