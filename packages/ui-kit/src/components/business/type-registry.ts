export type ParamControlTag =
	| 'check-box'
	| 'number-box'
	| 'number-var'
	| 'text-box'
	| 'keyboard-box'
	| 'select-box'
	| 'color-box'
	| 'custom-box'
	| 'param-list'
	| 'repeatable-group';

export interface ParamControlSpec {
	tag: ParamControlTag;
	props?: Record<string, unknown>;
}

export interface TypeRegistryDataSource {
	createEasingItems(): unknown[];
	createTeamItems(): unknown[];
	getAttributeItems(filter: string, flag: string, unlinked: boolean): unknown[];
	getStringItems(filter: string, flag: boolean): unknown[];
}

interface Param {
	min?: number;
	max?: number;
	decimals?: number;
	placeholder?: string;
	dataItems?: unknown[];
	wrap?: boolean;
	filter?: string;
}

interface RegistryEntry {
	component: string;
	create(pane: unknown, param?: Param): ParamControlSpec;
}

export interface TypeRegistryApi {
	types: Record<string, RegistryEntry>;
	register(type: string, config: RegistryEntry): void;
	get(type: string): RegistryEntry;
	has(type: string): boolean;
}

export function createTypeRegistry(dataSource: TypeRegistryDataSource): TypeRegistryApi {
	const TypeRegistry: TypeRegistryApi = {
		types: {},

		register(type: string, config: RegistryEntry) {
			this.types[type] = config;
		},

		get(type: string) {
			return this.types[type];
		},

		has(type: string) {
			return type in this.types;
		}
	};

	const registerSpec = (
		type: string,
		component: string,
		create: (param: Param) => ParamControlSpec
	): void => {
		TypeRegistry.register(type, {
			component,
			create: (_pane: unknown, param?: Param) => create(param ?? {})
		});
	};

	const customSpec = (
		type: string,
		filter?: string,
		isPluginInput = false
	): ParamControlSpec => ({
		tag: 'custom-box',
		props: { type, filter: filter ?? '', isPluginInput }
	});

	registerSpec('boolean', 'check-box', () => ({
		tag: 'check-box',
		props: { standard: true, large: true }
	}));

	registerSpec('number', 'number-box', (param) => ({
		tag: 'number-box',
		props: { min: param.min, max: param.max, decimals: param.decimals }
	}));

	registerSpec('variable-number', 'number-var', (param) => ({
		tag: 'number-var',
		props: {
			min: param.min,
			max: param.max,
			decimals: param.decimals,
			isPluginInput: true
		}
	}));

	registerSpec('string', 'text-box', (param) => ({
		tag: 'text-box',
		props: { placeholder: param.placeholder }
	}));

	registerSpec('option', 'select-box', (param) => ({
		tag: 'select-box',
		props: { items: param.dataItems }
	}));

	registerSpec('easing', 'select-box', () => ({
		tag: 'select-box',
		props: { items: dataSource.createEasingItems() }
	}));

	registerSpec('team', 'select-box', () => ({
		tag: 'select-box',
		props: { items: dataSource.createTeamItems() }
	}));

	registerSpec('variable', 'custom-box', () => customSpec('global-variable', ''));

	registerSpec('attribute', 'custom-box', (param) =>
		param.filter === 'any'
			? customSpec('attribute')
			: {
					tag: 'select-box',
					props: { items: dataSource.getAttributeItems(param.filter!, '', true) }
				}
	);

	registerSpec('attribute-key', 'custom-box', (param) =>
		param.filter === 'any'
			? customSpec('attribute')
			: {
					tag: 'select-box',
					props: { items: dataSource.getAttributeItems(param.filter!, '', true) }
				}
	);

	registerSpec('attribute-group', 'custom-box', () => customSpec('attribute-group'));

	registerSpec('enum', 'custom-box', (param) =>
		param.filter === 'any'
			? customSpec('enum-string')
			: {
					tag: 'select-box',
					props: { items: dataSource.getStringItems(param.filter!, true) }
				}
	);

	registerSpec('enum-value', 'custom-box', (param) =>
		param.filter === 'any'
			? customSpec('enum-string')
			: {
					tag: 'select-box',
					props: { items: dataSource.getStringItems(param.filter!, true) }
				}
	);

	registerSpec('enum-group', 'custom-box', () => customSpec('enum-group'));

	registerSpec('actor', 'custom-box', () => customSpec('preset-object', 'actor'));
	registerSpec('region', 'custom-box', () => customSpec('preset-object', 'region'));
	registerSpec('light', 'custom-box', () => customSpec('preset-object', 'light'));
	registerSpec('animation', 'custom-box', () => customSpec('preset-object', 'animation'));
	registerSpec('particle', 'custom-box', () => customSpec('preset-object', 'particle'));
	registerSpec('parallax', 'custom-box', () => customSpec('preset-object', 'parallax'));
	registerSpec('tilemap', 'custom-box', () => customSpec('preset-object', 'tilemap'));
	registerSpec('element', 'custom-box', () => customSpec('preset-element'));
	registerSpec('element-id', 'custom-box', () => customSpec('preset-element'));
	registerSpec('file', 'custom-box', (param) => customSpec('file', param.filter));

	registerSpec('variable-getter', 'custom-box', () => customSpec('variable', 'all', true));
	registerSpec('variable-setter', 'custom-box', () => customSpec('variable', 'all', true));
	registerSpec('actor-getter', 'custom-box', () => customSpec('actor', '', true));
	registerSpec('skill-getter', 'custom-box', () => customSpec('skill', '', true));
	registerSpec('state-getter', 'custom-box', () => customSpec('state', '', true));
	registerSpec('equipment-getter', 'custom-box', () => customSpec('equipment', '', true));
	registerSpec('item-getter', 'custom-box', () => customSpec('item', '', true));
	registerSpec('element-getter', 'custom-box', () => customSpec('element', '', true));
	registerSpec('position-getter', 'custom-box', () => customSpec('position', '', true));

	registerSpec('number[]', 'custom-box', () => customSpec('array', 'number'));
	registerSpec('string[]', 'custom-box', () => customSpec('array', 'string'));

	registerSpec('param-list', 'param-list', () => ({ tag: 'param-list' }));
	registerSpec('repeatable-group', 'custom-box', () => ({ tag: 'repeatable-group' }));
	registerSpec('keycode', 'keyboard-box', () => ({ tag: 'keyboard-box' }));
	registerSpec('color', 'color-box', () => ({ tag: 'color-box' }));

	return TypeRegistry;
}
