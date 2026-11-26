import { elementDataOf } from '../../../../utils/element-data';
import { describe, expect, it } from 'vitest';
import { createCustomBoxElement } from '../custom-box-api';

describe('createCustomBoxElement', () => {
	it('creates a custom-box element with api attached', () => {
		const { root: el, api } = createCustomBoxElement();
		expect(el.classList.contains('custom-box')).toBe(true);
		// 契约锁：元素上不再挂方法
		expect(typeof (el as unknown as Record<string, unknown>).read).toBe('undefined');
		expect(typeof api.read).toBe('function');
		expect(typeof api.write).toBe('function');
		expect(typeof api.input).toBe('function');
		expect(typeof api.update).toBe('function');
		expect(typeof api.enable).toBe('function');
		expect(typeof api.disable).toBe('function');
		expect(typeof api.on).toBe('function');
	});

	it('supports type/filter property proxy', () => {
		const { root: el, api } = createCustomBoxElement();
		api.type = 'actor';
		api.filter = 'object';
		expect(api.type).toBe('actor');
		expect(api.filter).toBe('object');
		// 元素上保留同名视图（选择器与变量框族按元素读）
		expect(el.getAttribute('type')).toBe('actor');
		expect(el.getAttribute('filter')).toBe('object');
	});

	it('write/read roundtrip', () => {
		const { root: el, api } = createCustomBoxElement();
		api.write({ id: 1, name: 'Hero' });
		expect(api.read()).toEqual({ id: 1, name: 'Hero' });
		expect(elementDataOf<{ info: HTMLElement }>(el).info).toBeTruthy();
	});

	it('renders parser text when parser injected', () => {
		const { root: el, api } = createCustomBoxElement({
			type: 'actor',
			parsers: {
				actor: (actor: unknown) => ({ text: 'Actor:' + (actor as { name: string }).name })
			}
		});
		api.write({ id: 1, name: 'Hero' });
		expect(elementDataOf<{ info: HTMLElement }>(el).info.textContent).toBe('Actor:Hero');
	});
});
