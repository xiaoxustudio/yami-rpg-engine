import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h, withDirectives } from 'vue';
import { vWheel } from '../wheel';

/**
 * 这些处理器需要 `preventDefault()`（滚轮缩放 / 调值），不能被动化；
 * 但必须**显式** `{ passive: false }`，否则 Chromium 会打「非 passive wheel 监听」告警。
 */
describe('v-wheel', () => {
	it('以显式 passive:false 注册，并转发 wheel 事件', () => {
		const handler = vi.fn();
		const spy = vi.spyOn(HTMLElement.prototype, 'addEventListener');
		const Comp = defineComponent({
			render: () => withDirectives(h('div'), [[vWheel, handler]])
		});
		const wrapper = mount(Comp);

		expect(spy).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false });

		wrapper.element.dispatchEvent(new WheelEvent('wheel', { deltaY: 1 }));
		expect(handler).toHaveBeenCalledTimes(1);

		spy.mockRestore();
	});
});
