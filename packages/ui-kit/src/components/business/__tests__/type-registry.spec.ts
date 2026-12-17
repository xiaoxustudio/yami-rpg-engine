import { describe, it, expect, vi } from 'vitest';
import { setElementApi } from '../../../utils/element-apis';
import { createTypeRegistry } from '../type-registry';

function makeDataSource() {
	return {
		createEasingItems: vi.fn(() => [{ value: 'ease' }]),
		createTeamItems: vi.fn(() => [{ value: 'team1' }]),
		getAttributeItems: vi.fn(() => [{ value: 'hp' }]),
		getStringItems: vi.fn(() => [{ value: 'en1' }])
	};
}

/** 控件元素：能力挂旁表，元素只作 DOM（与真实工厂同构）。 */
function controlElement(api: Record<string, unknown>) {
	const el = document.createElement('div');
	setElementApi(el, api as never);
	return el;
}

function makePane() {
	const withInput = (api: Record<string, unknown> = {}) => ({
		tag: 'x',
		label: document.createElement('div'),
		input: controlElement({ loadItems: vi.fn(), setPlaceholder: vi.fn(), ...api })
	});
	const numberBoxInput = document.createElement('input');
	const numberBoxSetDecimals = vi.fn();
	const numberBox = controlElement({
		setPlaceholder: vi.fn(),
		input: numberBoxInput,
		setDecimals: numberBoxSetDecimals
	});
	const numBoxSetDecimals = vi.fn();
	const numBoxEl = controlElement({
		setPlaceholder: vi.fn(),
		input: numberBoxInput,
		setDecimals: numBoxSetDecimals
	});
	const varBox = { isPluginInput: false };
	const selectApi = { loadItems: vi.fn() };
	return {
		createCheckBox: vi.fn(() => withInput()),
		createColorBox: vi.fn(() => withInput()),
		createCustomBox: vi.fn(() => withInput()),
		createKeyboardBox: vi.fn(() => withInput()),
		createNumberBox: vi.fn(() => ({
			tag: 'number-box',
			label: document.createElement('div'),
			input: numberBox
		})),
		createNumberVar: vi.fn(() => {
			const el = controlElement({ numBox: numBoxEl, varBox });
			return { tag: 'number-var', label: document.createElement('div'), input: el };
		}),
		createRepeatableGroup: vi.fn(() => withInput()),
		createSelectBox: vi.fn(() => ({
			tag: 'select-box',
			label: document.createElement('div'),
			input: controlElement(selectApi)
		})),
		createTextBox: vi.fn(() => withInput()),
		selectApi,
		numBoxEl,
		numBoxInput: numberBoxInput,
		numberBoxInput,
		numberBoxSetDecimals,
		numBoxSetDecimals,
		varBox
	};
}

describe('type-registry', () => {
	it('registers types and exposes get/has', () => {
		const registry = createTypeRegistry(makeDataSource());
		expect(Object.keys(registry.types).length).toBe(38);
		expect(registry.has('boolean')).toBe(true);
		expect(registry.has('color')).toBe(true);
		expect(registry.has('unknown')).toBe(false);
		expect(registry.get('boolean').component).toBe('check-box');
	});

	it('boolean create calls pane.createCheckBox', () => {
		const registry = createTypeRegistry(makeDataSource());
		const pane = makePane();
		const wrap = registry.get('boolean').create(pane);
		expect(pane.createCheckBox).toHaveBeenCalled();
		expect(wrap).toBeTruthy();
	});

	it('number create applies min/max/decimals', () => {
		const registry = createTypeRegistry(makeDataSource());
		const pane = makePane();
		const wrap = registry.get('number').create(pane, { min: 1, max: 10, decimals: 2 });
		expect(wrap).toBeTruthy();
		expect(pane.numberBoxInput.min).toBe('1');
		expect(pane.numberBoxInput.max).toBe('10');
		expect(pane.numberBoxSetDecimals).toHaveBeenCalledWith(2);
	});

	it('variable-number create configures number box and var box through control API', () => {
		const registry = createTypeRegistry(makeDataSource());
		const pane = makePane();
		const wrap = registry.get('variable-number').create(pane, { min: 1, max: 10, decimals: 2 });
		expect(wrap).toBeTruthy();
		expect(pane.numBoxInput.min).toBe('1');
		expect(pane.numBoxInput.max).toBe('10');
		expect(pane.numBoxSetDecimals).toHaveBeenCalledWith(2);
		expect(pane.varBox.isPluginInput).toBe(true);
	});

	it('easing create uses injected dataSource', () => {
		const dataSource = makeDataSource();
		const registry = createTypeRegistry(dataSource);
		const pane = makePane();
		registry.get('easing').create(pane);
		expect(dataSource.createEasingItems).toHaveBeenCalled();
		expect(pane.createSelectBox).toHaveBeenCalled();
		expect(pane.selectApi.loadItems).toHaveBeenCalled();
	});

	it('attribute with filter uses dataSource.getAttributeItems', () => {
		const dataSource = makeDataSource();
		const registry = createTypeRegistry(dataSource);
		const pane = makePane();
		registry.get('attribute').create(pane, { filter: 'number' });
		expect(dataSource.getAttributeItems).toHaveBeenCalledWith('number', '', true);
		expect(pane.selectApi.loadItems).toHaveBeenCalled();
	});

	it('attribute with filter any uses custom box', () => {
		const dataSource = makeDataSource();
		const registry = createTypeRegistry(dataSource);
		const pane = makePane();
		registry.get('attribute').create(pane, { filter: 'any' });
		expect(pane.createCustomBox).toHaveBeenCalled();
		expect(dataSource.getAttributeItems).not.toHaveBeenCalled();
	});

	it('repeatable-group delegates to pane factory', () => {
		const registry = createTypeRegistry(makeDataSource());
		const pane = makePane();
		registry.get('repeatable-group').create(pane, { filter: '' });
		expect(pane.createRepeatableGroup).toHaveBeenCalled();
	});
});
