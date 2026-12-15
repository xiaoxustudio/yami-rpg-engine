import { describe, expect, it } from 'vitest';
import { createNumberBoxElement } from '../number-box-api';

describe('createNumberBoxElement', () => {
	it('creates number-box with input', () => {
		const { root, api } = createNumberBoxElement();
		expect(root.classList.contains('number-box')).toBe(true);
		expect(api.input!.type).toBe('number');
		// 契约锁：元素上不再挂方法，能力只在 api 上
		expect(typeof (root as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof api.read).toBe('function');
		expect(typeof api.write).toBe('function');
		expect(typeof api.enable).toBe('function');
		expect(typeof api.disable).toBe('function');
	});

	it('read clamps to min/max', () => {
		const { api } = createNumberBoxElement({ min: '0', max: '10' });
		api.input!.value = '25';
		expect(api.read()).toBe(10);
		api.input!.value = '-5';
		expect(api.read()).toBe(0);
	});

	it('wheel on focused input steps value and prevents default', () => {
		const { root, api } = createNumberBoxElement({ min: '0', max: '10', modelValue: 5 });
		document.body.appendChild(root);
		const input = api.input!;
		input.focus();
		let changes = 0;
		root.addEventListener('change', () => changes++);
		const event = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
		const notCanceled = input.dispatchEvent(event);
		expect(notCanceled).toBe(false);
		expect(event.defaultPrevented).toBe(true);
		expect(input.value).toBe('4');
		expect(changes).toBe(1);
		root.remove();
	});

	it('write/read roundtrip with decimals', () => {
		const { api } = createNumberBoxElement({
			min: '0',
			max: '100',
			decimals: 2
		});
		api.write('3.14159');
		expect(api.read()).toBe(3.14);
	});
});
