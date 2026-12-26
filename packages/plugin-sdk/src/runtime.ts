export interface RuntimeParameterOption {
	label?: string;
	labelKey?: string;
	value: string | number | boolean;
}

export type RuntimeParameterType =
	| 'string'
	| 'number'
	| 'boolean'
	| 'option'
	| 'file'
	| 'color'
	| 'variable'
	| 'variable-getter'
	| 'keycode'
	| 'number[]'
	| 'string[]'
	| 'option[]'
	| 'repeatable-group'
	| 'param-list'
	| (string & {});

export interface RuntimeParameterSchema {
	key: string;
	type: RuntimeParameterType;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	group?: string | null;
	alias?: string;
	default?: unknown;
	value?: unknown;
	options?: RuntimeParameterOption[];
	minimum?: number;
	maximum?: number;
	step?: number;
	decimals?: number;
	pattern?: string;
	required?: boolean;
	minLength?: number;
	maxLength?: number;
	itemType?: string;
	repeatableGroup?: { parameters: RuntimeParameterSchema[] };
	readonly?: boolean;
	hidden?: boolean;
	placeholder?: string;
	label?: string;
	filter?: string;
	prefix?: string;
	suffix?: string;
	wrap?: boolean;
	[k: string]: unknown;
}

export interface RuntimePluginDependency {
	id: string;
	version?: string;
}

export interface RuntimePluginSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	author?: string;
	version?: string;
	link?: string;
	deprecated?: string | boolean;
	enabled?: boolean;
	requires?: RuntimePluginDependency[];
	parameters?: RuntimeParameterSchema[];
	values?: Record<string, unknown>;
	code?: string;
	order?: number;
	template?: string;
	script?: string;
	files?: string[];
	[k: string]: unknown;
}

export interface RuntimeCommandSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	pluginId?: string;
	groupId?: string;
	parameters?: RuntimeParameterSchema[];
	order?: number;
	run?: (args?: Record<string, unknown>) => unknown;
	template?: string;
	alias?: string;
	keywords?: string;
	code?: string;
	script?: string;
	enabled?: boolean;
	[k: string]: unknown;
}

export interface RuntimeCommandGroupSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	order?: number;
	template?: string;
	commands?: RuntimeCommandSchema[];
	[k: string]: unknown;
}

export interface RuntimeScriptSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	role?: string;
	script?: string;
	code?: string;
	template?: string;
	order?: number;
	parameters?: RuntimeParameterSchema[];
	[k: string]: unknown;
}

export interface RuntimeSystemSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	order?: number;
	template?: string;
	[k: string]: unknown;
}
