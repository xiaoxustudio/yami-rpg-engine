export interface LocalizableContribution {
	i18nKey?: string;
	titleKey?: string;
	descriptionKey?: string;
	labelKey?: string;
}

export interface CommandContribution extends LocalizableContribution {
	id: string;
	title?: string;
	category?: string;
	description?: string;
	keywords?: string[];
	icon?: string;
	keybindings?: string[];
	run?: (args?: unknown) => unknown;
	[key: string]: unknown;
}

export type ViewLocation =
	| 'panel'
	| 'leftSidebar'
	| 'rightSidebar'
	| 'bottomPanel'
	| 'toolWindow'
	| 'mainArea'
	| (string & {});

export interface ViewContribution extends LocalizableContribution {
	id: string;
	title?: string;
	description?: string;
	location?: ViewLocation;
	icon?: string;
	order?: number;
	when?: string;
	component?: unknown;
	[key: string]: unknown;
}

export interface MenuContribution extends LocalizableContribution {
	id?: string;
	slot?: string;
	command?: string;
	title?: string;
	icon?: string;
	order?: number;
	when?: string;
	separator?: boolean;
	submenu?: MenuContribution[];
	[key: string]: unknown;
}

export interface StatusBarContribution extends LocalizableContribution {
	id?: string;
	position?: 'left' | 'right';
	text?: string;
	icon?: string;
	tooltip?: string;
	textKey?: string;
	tooltipKey?: string;
	command?: string;
	order?: number;
	component?: unknown;
	[key: string]: unknown;
}

export interface IconContribution extends LocalizableContribution {
	id: string;
	title?: string;
	glyph?: string;
	svg?: string;
	[key: string]: unknown;
}

export interface InspectorField extends LocalizableContribution {
	type: string;
	id?: string;
	title?: string;
	description?: string;
	component?: unknown;
	priority?: number;
	[key: string]: unknown;
}

export interface InspectorSectionContribution extends LocalizableContribution {
	id: string;
	title?: string;
	target?: string;
	component?: unknown;
	order?: number;
	[key: string]: unknown;
}

export type SettingsValueType = 'string' | 'number' | 'boolean' | 'select' | 'custom';

export interface SettingsOption {
	label: string;
	value: string | number | boolean;
}

export interface SettingsPropertySchema {
	type: SettingsValueType;
	fieldType?: string;
	title?: string;
	description?: string;
	default?: unknown;
	options?: SettingsOption[];
	minimum?: number;
	maximum?: number;
	step?: number;
	placeholder?: string;
}

export interface SettingsSchema {
	type?: 'object';
	properties: Record<string, SettingsPropertySchema>;
	required?: string[];
}

export interface SettingsContribution extends LocalizableContribution {
	id: string;
	title?: string;
	description?: string;
	scope?: 'application' | 'profile' | 'project';
	schema: SettingsSchema;
	[key: string]: unknown;
}

export interface ThemeContribution extends LocalizableContribution {
	id: string;
	title?: string;
	kind?: 'dark' | 'light';
	tokens: Record<string, string>;
	[key: string]: unknown;
}

export interface IdentifiedContribution extends LocalizableContribution {
	id: string;
	title?: string;
	description?: string;
	[key: string]: unknown;
}
