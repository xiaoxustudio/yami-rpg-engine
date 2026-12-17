import { describe, expect, it, vi, afterEach } from 'vitest';
import { createSelectListElement } from '../select-list-api';
import type { SelectListApi } from '../select-list-api';
import { elementDataOf } from '../../../../utils/element-data';

function makeBox(): { root: HTMLElement; api: SelectListApi } {
	return createSelectListElement();
}

function makeTarget() {
	const target = document.createElement('div');
	target.classList.add('select-box');
	Object.assign(target, {
		read: vi.fn(),
		write: vi.fn(),
		input: vi.fn()
	});
	elementDataOf<{ dataItems: Array<{ value: string; name: string }> }>(target).dataItems = [
		{ value: 'a', name: 'A' },
		{ value: 'b', name: 'B' }
	];
	elementDataOf<{ dataValue: unknown }>(target).dataValue = null;
	return target;
}

describe('YMSelectList scroll 监听（回归保护）', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('open 后绑定 scroll 事件监听', () => {
		const { root: box, api } = makeBox();
		const addSpy = vi.spyOn(box, 'addEventListener');
		api.open(makeTarget() as any);
		expect(addSpy).toHaveBeenCalledWith('scroll', expect.any(Function));
		expect(addSpy).toHaveBeenCalledWith('pointermove', expect.any(Function));
		api.close();
		if (box.isConnected) {
			box.remove();
		}
	});

	it('close 后移除 scroll 事件监听', () => {
		const { root: box, api } = makeBox();
		const removeSpy = vi.spyOn(box, 'removeEventListener');
		api.open(makeTarget() as any);
		api.close();
		expect(removeSpy).toHaveBeenCalledWith('scroll', expect.any(Function));
		expect(removeSpy).toHaveBeenCalledWith('pointermove', expect.any(Function));
		if (box.isConnected) {
			box.remove();
		}
	});

	it('open 把当前选中的远端项滚入视野并标记 selected', () => {
		const { root: box, api } = makeBox();
		Object.defineProperty(box, 'clientHeight', { value: 100, configurable: true });
		Object.defineProperty(box, 'scrollHeight', { value: 1200, configurable: true });
		const target = document.createElement('div');
		Object.assign(target, { read: vi.fn(), write: vi.fn(), input: vi.fn() });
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
		api.open(target as any);
		expect(api.selection?.textContent).toBe('Item 50');
		expect(api.selection?.classList.contains('selected')).toBe(true);
		expect(box.scrollTop).toBeGreaterThan(0);
		api.close();
		if (box.isConnected) {
			box.remove();
		}
	});
});
