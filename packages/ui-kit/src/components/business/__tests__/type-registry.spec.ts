import { describe, it, expect, vi } from 'vitest';
import { createTypeRegistry } from '@ui-kit/components/business/type-registry';

function makeDataSource() {
	return {
		createEasingItems: vi.fn(() => [{ value: 'ease' }]),
		createTeamItems: vi.fn(() => [{ value: 'team1' }]),
		getAttributeItems: vi.fn(() => [{ value: 'hp' }]),
		getStringItems: vi.fn(() => [{ value: 'en1' }])
	};
}

describe('type-registry', () => {
	it('registers types and exposes get/has', () => {
		const registry = createTypeRegistry(makeDataSource());
		expect(Object.keys(registry.types).length).toBe(39);
		expect(registry.has('boolean')).toBe(true);
		expect(registry.has('color')).toBe(true);
		expect(registry.has('unknown')).toBe(false);
		expect(registry.get('boolean').component).toBe('check-box');
	});

	it('boolean/number/variable-number produce control descriptors', () => {
		const registry = createTypeRegistry(makeDataSource());
		expect(registry.get('boolean').create(null)).toEqual({
			tag: 'check-box',
			props: { standard: true, large: true }
		});
		expect(registry.get('number').create(null, { min: 1, max: 10, decimals: 2 })).toEqual({
			tag: 'number-box',
			props: { min: 1, max: 10, decimals: 2 }
		});
		expect(
			registry.get('variable-number').create(null, { min: 1, max: 10, decimals: 2 })
		).toEqual({
			tag: 'number-var',
			props: { min: 1, max: 10, decimals: 2, isPluginInput: true }
		});
	});

	it('string/option/keycode/color produce descriptors with props', () => {
		const registry = createTypeRegistry(makeDataSource());
		expect(registry.get('string').create(null, { placeholder: 'name' })).toEqual({
			tag: 'text-box',
			props: { placeholder: 'name' }
		});
		const items = [{ name: 'A', value: 1 }];
		expect(registry.get('option').create(null, { dataItems: items })).toEqual({
			tag: 'select-box',
			props: { items }
		});
		expect(registry.get('keycode').create(null)).toEqual({ tag: 'keyboard-box' });
		expect(registry.get('color').create(null)).toEqual({ tag: 'color-box' });
	});

	it('easing/team/attribute/enum select sources come from dataSource', () => {
		const dataSource = makeDataSource();
		const registry = createTypeRegistry(dataSource);
		expect(registry.get('easing').create(null)).toEqual({
			tag: 'select-box',
			props: { items: [{ value: 'ease' }] }
		});
		expect(registry.get('team').create(null)).toEqual({
			tag: 'select-box',
			props: { items: [{ value: 'team1' }] }
		});
		expect(registry.get('attribute').create(null, { filter: 'number' })).toEqual({
			tag: 'select-box',
			props: { items: [{ value: 'hp' }] }
		});
		expect(registry.get('attribute').create(null, { filter: 'any' })).toEqual({
			tag: 'custom-box',
			props: { type: 'attribute', filter: '', isPluginInput: false }
		});
		expect(registry.get('enum').create(null, { filter: 'string' })).toEqual({
			tag: 'select-box',
			props: { items: [{ value: 'en1' }] }
		});
		expect(registry.get('enum').create(null, { filter: 'any' })).toEqual({
			tag: 'custom-box',
			props: { type: 'enum-string', filter: '', isPluginInput: false }
		});
		expect(dataSource.createEasingItems).toHaveBeenCalled();
		expect(dataSource.createTeamItems).toHaveBeenCalled();
		expect(dataSource.getAttributeItems).toHaveBeenCalledWith('number', '', true);
		expect(dataSource.getStringItems).toHaveBeenCalledWith('string', true);
	});

	it('custom-box types carry type/filter/isPluginInput props', () => {
		const registry = createTypeRegistry(makeDataSource());
		expect(registry.get('file').create(null, { filter: 'image' })).toEqual({
			tag: 'custom-box',
			props: { type: 'file', filter: 'image', isPluginInput: false }
		});
		expect(registry.get('actor').create(null)).toEqual({
			tag: 'custom-box',
			props: { type: 'preset-object', filter: 'actor', isPluginInput: false }
		});
		expect(registry.get('variable-getter').create(null)).toEqual({
			tag: 'custom-box',
			props: { type: 'variable', filter: 'all', isPluginInput: true }
		});
		expect(registry.get('number[]').create(null)).toEqual({
			tag: 'custom-box',
			props: { type: 'array', filter: 'number', isPluginInput: false }
		});
	});

	it('repeatable-group produces a repeatable-group descriptor without factories', () => {
		const registry = createTypeRegistry(makeDataSource());
		expect(registry.get('repeatable-group').create(null, { filter: '' })).toEqual({
			tag: 'repeatable-group'
		});
		expect(registry.get('param-list').create(null)).toEqual({ tag: 'param-list' });
	});
});
