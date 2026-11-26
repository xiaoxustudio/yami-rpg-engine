import { describe, expect, it } from 'vitest';
import { createTextAreaElement } from '../text-area-api';

describe('createTextAreaElement', () => {
	it('creates text-area with textarea', () => {
		const { root, api } = createTextAreaElement();
		expect(root.classList.contains('text-area')).toBe(true);
		expect(api.input!.tagName).toBe('TEXTAREA');
		// 契约锁：元素上不再挂方法
		expect(typeof (root as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof api.read).toBe('function');
		expect(typeof api.write).toBe('function');
		expect(typeof api.insert).toBe('function');
		expect(typeof api.enable).toBe('function');
		expect(typeof api.disable).toBe('function');
	});

	it('write/read roundtrip', () => {
		const { api } = createTextAreaElement();
		api.write('hello\nworld');
		expect(api.read()).toBe('hello\nworld');
		expect(api.input!.value).toBe('hello\nworld');
	});

	it('enable/disable toggles disabled class', () => {
		const { root, api } = createTextAreaElement();
		api.disable();
		expect(root.classList.contains('disabled')).toBe(true);
		api.enable();
		expect(root.classList.contains('disabled')).toBe(false);
	});
});
