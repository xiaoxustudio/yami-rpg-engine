import { describe, expect, it } from 'vitest';
import { createRadioBoxElement } from '../radio-box-api';
import { elementDataOf } from '../../../../utils/element-data';

describe('createRadioBoxElement', () => {
	it('creates radio-box with proxy', () => {
		const { root: el, api } = createRadioBoxElement({ name: 'grp', value: 'a' });
		document.body.appendChild(el);
		expect(el.classList.contains('radio-box')).toBe(true);
		expect(el.getAttribute('name')).toBe('grp');
		expect(api.dataValue).toBe('a');
		expect(elementDataOf<{ proxy?: { read(): unknown } }>(el).proxy).toBeTruthy();
		// 契约锁：元素上不再挂方法
		expect(typeof (el as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof api.read).toBe('function');
		el.remove();
	});

	it('shares proxy across same group', () => {
		const { root: a } = createRadioBoxElement({ name: 'g2', value: 'a' });
		const { root: b } = createRadioBoxElement({ name: 'g2', value: 'b' });
		document.body.appendChild(a);
		document.body.appendChild(b);
		expect(elementDataOf<{ proxy?: unknown }>(a).proxy).toBe(
			elementDataOf<{ proxy?: unknown }>(b).proxy
		);
		a.remove();
		b.remove();
	});

	it('input selects value and updates proxy', () => {
		const { root: a } = createRadioBoxElement({ name: 'g3', value: 'a' });
		const { root: b, api: bApi } = createRadioBoxElement({ name: 'g3', value: 'b' });
		document.body.appendChild(a);
		document.body.appendChild(b);
		bApi.input('b');
		expect(elementDataOf<{ proxy: { read(): unknown } }>(b).proxy.read()).toBe('b');
		expect(a.classList.contains('selected')).toBe(false);
		expect(b.classList.contains('selected')).toBe(true);
		a.remove();
		b.remove();
	});

	it('standard mode adds radio-mark', () => {
		const { root: el } = createRadioBoxElement({
			standard: true,
			name: 'g4',
			value: 'x'
		});
		expect(el.querySelector('.radio-mark')).toBeTruthy();
		expect(el.tabIndex).toBe(0);
	});
});
