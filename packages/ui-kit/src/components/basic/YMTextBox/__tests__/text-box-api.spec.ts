import { describe, expect, it } from 'vitest';
import { createTextBoxElement } from '../text-box-api';

describe('createTextBoxElement', () => {
	it('creates a text-box element and returns { root, api }', () => {
		const { root, api } = createTextBoxElement();
		expect(root.classList.contains('text-box')).toBe(true);
		expect(api.input).toBeTruthy();
		// 契约锁：元素上不再挂方法
		expect(typeof (root as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof api.read).toBe('function');
		expect(typeof api.write).toBe('function');
		expect(typeof api.insert).toBe('function');
		expect(typeof api.enable).toBe('function');
		expect(typeof api.disable).toBe('function');
		expect(typeof api.on).toBe('function');
		expect(typeof api.addCloseButton).toBe('function');
		expect(typeof api.deleteInputContent).toBe('function');
		// 元素上只剩 input 视图，方法不挂元素
		expect((root as unknown as Record<string, unknown>).addCloseButton).toBeUndefined();
		expect((root as unknown as Record<string, unknown>).deleteInputContent).toBeUndefined();
	});

	it('write/read roundtrip', () => {
		const { api } = createTextBoxElement();
		api.write('Hello');
		expect(api.read()).toBe('Hello');
		expect(api.input!.value).toBe('Hello');
	});
});
