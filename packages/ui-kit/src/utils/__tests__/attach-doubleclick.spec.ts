import { describe, expect, it, vi } from 'vitest';
import { attachDoubleclick } from '../dom';

/**
 * `attachDoubleclick` 现在返回 `detach()`：命令列表原地热更要精确移除旧监听，
 * 而内部共享的 `doubleclickPointerdown` 引用调用方拿不到，只能由这里交回。
 */
describe('attachDoubleclick detach', () => {
	it('detach 后双击不再回调，且重复 detach 安全', () => {
		const el = document.createElement('div');
		document.body.appendChild(el);
		const listener = vi.fn();
		const detach = attachDoubleclick(el, listener);

		el.dispatchEvent(new MouseEvent('doubleclick', { bubbles: true }));
		expect(listener).toHaveBeenCalledTimes(1);

		detach();
		el.dispatchEvent(new MouseEvent('doubleclick', { bubbles: true }));
		expect(listener).toHaveBeenCalledTimes(1);

		expect(() => detach()).not.toThrow();
		el.remove();
	});

	it('pointerdown 探针被移除：两次按下不再合成 doubleclick', () => {
		const el = document.createElement('div');
		document.body.appendChild(el);
		const self = document.createElement('div');
		el.appendChild(self);
		const listener = vi.fn();
		const detach = attachDoubleclick(el, listener);

		detach();
		self.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		self.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
		expect(listener).not.toHaveBeenCalled();

		el.remove();
	});
});
