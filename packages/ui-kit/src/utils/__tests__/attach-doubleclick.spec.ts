import { describe, expect, it, vi } from 'vitest';
import { attachDoubleclick, getRelativeCoords, isInContent } from '@ui-kit/utils/dom';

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

describe('attachDoubleclick 滚动容器', () => {
	const makeList = (scrollTop: number) => {
		const list = document.createElement('div');
		document.body.appendChild(list);
		Object.defineProperty(list, 'clientWidth', { value: 400, configurable: true });
		Object.defineProperty(list, 'clientHeight', { value: 200, configurable: true });
		Object.defineProperty(list, 'scrollLeft', { value: 0, configurable: true, writable: true });
		Object.defineProperty(list, 'scrollTop', {
			value: scrollTop,
			configurable: true,
			writable: true
		});
		list.getBoundingClientRect = () => ({ left: 0, top: 0 }) as DOMRect;
		const row = document.createElement('div');
		list.appendChild(row);
		return { list, row };
	};

	it('滚动后指针坐标换回视口坐标（isInContent 不会被 scrollTop 判成越界）', () => {
		const { list, row } = makeList(120);
		const event = new PointerEvent('pointerdown', {
			bubbles: true,
			button: 0,
			clientX: 40,
			clientY: 30
		});
		row.dispatchEvent(event);

		expect(getRelativeCoords(event, list)).toEqual({ x: 40, y: 150 });
		expect(isInContent(list, event)).toBe(true);
		list.remove();
	});

	it('滚动后同一行两次按下仍合成 doubleclick', () => {
		const { list, row } = makeList(120);
		const listener = vi.fn();
		const detach = attachDoubleclick(list, listener);
		const press = () => {
			row.dispatchEvent(
				new PointerEvent('pointerdown', {
					bubbles: true,
					button: 0,
					clientX: 40,
					clientY: 30
				})
			);
		};

		press();
		press();
		expect(listener).toHaveBeenCalledTimes(1);

		detach();
		list.remove();
	});
});
