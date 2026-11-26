import { describe, expect, it } from 'vitest';
import { createCheckBoxElement } from '../check-box-api';

describe('createCheckBoxElement', () => {
	it('creates check-box and returns { root, api }', () => {
		const { root, api } = createCheckBoxElement();
		expect(root.classList.contains('check-box')).toBe(true);
		// 契约锁：元素上不再挂方法，能力只在 api 上
		expect(typeof (root as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof (root as unknown as Record<string, unknown>).write).toBe('undefined');
		expect(typeof api.read).toBe('function');
		expect(typeof api.write).toBe('function');
		expect(typeof api.input).toBe('function');
		expect(typeof api.enable).toBe('function');
		expect(typeof api.disable).toBe('function');
		expect(typeof api.relate).toBe('function');
		expect(typeof api.on).toBe('function');
	});

	it('write/read roundtrip with selected class', () => {
		const { root, api } = createCheckBoxElement();
		api.write(true);
		expect(api.read()).toBe(true);
		expect(root.classList.contains('selected')).toBe(true);
		api.write(false);
		expect(api.read()).toBe(false);
		expect(root.classList.contains('selected')).toBe(false);
	});

	it('pointerdown toggles value', () => {
		const { root, api } = createCheckBoxElement();
		root.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
		expect(api.read()).toBe(true);
		root.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
		expect(api.read()).toBe(false);
	});

	it('standard mode adds check-mark span', () => {
		const { root } = createCheckBoxElement({ standard: true });
		expect(root.querySelector('.check-mark')).toBeTruthy();
		expect(root.tabIndex).toBe(0);
	});

	it('relate toggles related elements', () => {
		const { api } = createCheckBoxElement();
		const target = document.createElement('div');
		api.relate([target]);
		api.write(true);
		expect(target.classList.contains('disabled')).toBe(false);
		api.write(false);
		expect(target.classList.contains('disabled')).toBe(true);
	});
});
