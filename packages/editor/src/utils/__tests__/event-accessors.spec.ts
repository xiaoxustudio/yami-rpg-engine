import { afterEach, describe, expect, it } from 'vitest';
import { installNumpadDeleteAdapter, isNumpadDelete } from '../event-accessors';

const press = (target: EventTarget, key: string, code: string): void => {
	target.dispatchEvent(
		new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, code })
	);
};

describe('小键盘 Delete 适配（NumLock 关闭时 . 的 key 是 Delete）', () => {
	let dispose: (() => void) | null = null;

	afterEach(() => {
		dispose?.();
		dispose = null;
		document.body.innerHTML = '';
	});

	it('isNumpadDelete 只认「code 是 NumpadDecimal 且 key 是 Delete」', () => {
		expect(
			isNumpadDelete(new KeyboardEvent('keydown', { key: 'Delete', code: 'NumpadDecimal' }))
		).toBe(true);
		expect(
			isNumpadDelete(new KeyboardEvent('keydown', { key: '.', code: 'NumpadDecimal' }))
		).toBe(false);
		expect(
			isNumpadDelete(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete' }))
		).toBe(false);
	});

	it('普通焦点元素上会被转成标准 Delete 事件（只转一次）', () => {
		dispose = installNumpadDeleteAdapter();
		const element = document.createElement('div');
		document.body.appendChild(element);
		const codes: string[] = [];
		element.addEventListener('keydown', (event) => codes.push((event as KeyboardEvent).code));

		press(element, 'Delete', 'NumpadDecimal');

		expect(codes).toEqual(['Delete']);
	});

	it('NumLock 打开时（key 是 "."）不转换', () => {
		dispose = installNumpadDeleteAdapter();
		const element = document.createElement('div');
		document.body.appendChild(element);
		const codes: string[] = [];
		element.addEventListener('keydown', (event) => codes.push((event as KeyboardEvent).code));

		press(element, '.', 'NumpadDecimal');

		expect(codes).toEqual(['NumpadDecimal']);
	});

	it('输入框里不转换，原生删除保持可用', () => {
		dispose = installNumpadDeleteAdapter();
		const input = document.createElement('input');
		document.body.appendChild(input);
		const codes: string[] = [];
		input.addEventListener('keydown', (event) => codes.push((event as KeyboardEvent).code));

		press(input, 'Delete', 'NumpadDecimal');

		expect(codes).toEqual(['NumpadDecimal']);
	});

	it('dispose 后不再转换', () => {
		dispose = installNumpadDeleteAdapter();
		dispose();
		dispose = null;
		const element = document.createElement('div');
		document.body.appendChild(element);
		const codes: string[] = [];
		element.addEventListener('keydown', (event) => codes.push((event as KeyboardEvent).code));

		press(element, 'Delete', 'NumpadDecimal');

		expect(codes).toEqual(['NumpadDecimal']);
	});
});
