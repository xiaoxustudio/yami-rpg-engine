import { describe, expect, it } from 'vitest';
import { createColorBoxElement } from '../color-box-api';

describe('createColorBoxElement', () => {
	it('creates color-box with foreground and returns { root, api }', () => {
		const { root, api } = createColorBoxElement();
		expect(root.classList.contains('color-box')).toBe(true);
		expect(root.querySelector('.color-box-foreground')).toBeTruthy();
		// 契约锁：元素上不再挂方法
		expect(typeof (root as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof api.read).toBe('function');
		expect(typeof api.write).toBe('function');
		expect(typeof api.input).toBe('function');
		expect(typeof api.enable).toBe('function');
		expect(typeof api.disable).toBe('function');
	});

	it('write sets foreground rgba', () => {
		const { api } = createColorBoxElement();
		api.write('ff0000ff');
		expect(api.read()).toBe('ff0000ff');
		expect(api.foreground.style.backgroundColor).toBe('rgb(255, 0, 0)');
	});

	it('click calls colorPicker injection', () => {
		let opened = false;
		const { root } = createColorBoxElement({
			colorPicker: () => (opened = true)
		});
		root.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(opened).toBe(true);
	});
});
