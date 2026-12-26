import type {
	RuntimeCommandSchema,
	RuntimeParameterSchema,
	RuntimePluginSchema,
	RuntimeScriptSchema
} from '@open-yami/plugin-sdk';
import {
	activeRuntimeCommands,
	activeRuntimePlugins,
	activeRuntimeScripts
} from './runtime-bridge';

export type RuntimeMetaOverviewShape = {
	requires: { plugin: string; version: string }[];
	plugin?: string;
	author?: string;
	link?: string;
	version?: string;
	deprecated?: string | boolean;
	desc?: string;
	code?: string;
	groupId?: string;
};

export type RuntimeMetaParameterShape = {
	key: string;
	type: string;
	value: unknown;
	group: string | null;
	options?: (string | number | boolean)[];
	dataItems?: { name: string; value: unknown }[];
	min?: number;
	max?: number;
	decimals?: number;
	filter?: string;
	alias?: string;
	desc?: string;
	placeholder?: string;
	readonly?: boolean;
	hidden?: boolean;
	prefix?: string;
	suffix?: string;
	itemType?: string;
	repeatableGroup?: { parameters: RuntimeMetaParameterShape[] };
	validate?: {
		pattern: RegExp | null;
		notEmpty: boolean | null;
		minLength?: number;
		maxLength?: number;
	};
	[k: string]: unknown;
};

export type RuntimeMetaShape = {
	overview: RuntimeMetaOverviewShape;
	parameters: RuntimeMetaParameterShape[];
	manager: {
		states: Record<string, boolean>;
		update: (parameters: Record<string, unknown>) => void;
	};
	langMap: {
		active: string;
		update(): { active: string; get(key: string | undefined): string };
	};
};

export type RuntimeMetaManifestEntry = {
	parameters: RuntimeMetaParameterShape[] | null;
	langMap: RuntimeMetaShape['langMap'];
	manager: RuntimeMetaShape['manager'];
	overview?: RuntimeMetaOverviewShape;
};

const identityLangMap = () => ({
	active: '',
	update() {
		return {
			active: '',
			get(key: string | undefined): string {
				return key ?? '';
			}
		};
	}
});

function normalizeType(type: string): string {
	if (type === 'image' || type === 'audio') return 'file';
	return type;
}

function safeRegExp(pattern: string): RegExp | null {
	try {
		return new RegExp(pattern);
	} catch {
		return null;
	}
}

export function runtimeParameterToMeta(
	parameter: RuntimeParameterSchema
): RuntimeMetaParameterShape {
	const type = normalizeType(parameter.type);
	const options = parameter.options;
	const values = options?.map((option) => option.value) ?? [];
	const dataItems = options?.map((option) => ({
		name: option.label ?? String(option.value),
		value: option.value
	}));
	const hasValidate =
		parameter.required !== undefined ||
		parameter.minLength !== undefined ||
		parameter.maxLength !== undefined ||
		parameter.pattern !== undefined;
	const meta: RuntimeMetaParameterShape = {
		key: parameter.key,
		type,
		value: parameter.value ?? parameter.default,
		group: parameter.group ?? null,
		filter: typeof parameter.filter === 'string' ? parameter.filter : undefined,
		alias: parameter.title ?? parameter.alias ?? parameter.key,
		desc: parameter.description,
		placeholder: parameter.placeholder,
		readonly: parameter.readonly,
		hidden: parameter.hidden,
		min: parameter.minimum,
		max: parameter.maximum,
		decimals: parameter.decimals
	};
	if (hasValidate) {
		meta.validate = {
			notEmpty: parameter.required ?? null,
			minLength: parameter.minLength,
			maxLength: parameter.maxLength,
			pattern: parameter.pattern ? safeRegExp(parameter.pattern) : null
		};
	}
	if (type === 'option') {
		meta.options = values;
		meta.dataItems = dataItems;
	}
	if (parameter.itemType !== undefined) {
		meta.itemType = parameter.itemType;
	}
	if (parameter.repeatableGroup && Array.isArray(parameter.repeatableGroup.parameters)) {
		meta.repeatableGroup = {
			parameters: parameter.repeatableGroup.parameters.map(runtimeParameterToMeta)
		};
	}
	return meta;
}

function pluginOverview(plugin: RuntimePluginSchema): RuntimeMetaOverviewShape {
	return {
		requires: (plugin.requires ?? []).map((requirement) => ({
			plugin: requirement.id,
			version: requirement.version ?? ''
		})),
		plugin: plugin.title ?? plugin.id,
		author: plugin.author,
		link: plugin.link,
		version: plugin.version,
		deprecated: plugin.deprecated,
		desc: plugin.description,
		code: plugin.code
	};
}

function commandOverview(command: RuntimeCommandSchema): RuntimeMetaOverviewShape {
	return {
		requires: [],
		plugin: command.title ?? command.id,
		desc: command.description,
		code: command.code,
		groupId: command.groupId
	};
}

function scriptOverview(script: RuntimeScriptSchema): RuntimeMetaOverviewShape {
	return {
		requires: [],
		plugin: script.title ?? script.id,
		desc: script.description,
		code: script.code
	};
}

function buildMeta(
	overview: RuntimeMetaOverviewShape,
	parameters: RuntimeParameterSchema[] | undefined
): RuntimeMetaShape {
	return {
		overview,
		parameters: (parameters ?? []).map(runtimeParameterToMeta),
		manager: {
			states: {},
			update() {}
		},
		langMap: identityLangMap()
	};
}

export function buildRuntimeMetaMap(): Record<string, RuntimeMetaShape> {
	const map: Record<string, RuntimeMetaShape> = {};
	for (const plugin of activeRuntimePlugins()) {
		map[plugin.id] = buildMeta(pluginOverview(plugin), plugin.parameters);
	}
	for (const command of activeRuntimeCommands()) {
		map[command.id] = buildMeta(commandOverview(command), command.parameters);
	}
	for (const script of activeRuntimeScripts()) {
		map[script.id] = buildMeta(scriptOverview(script), script.parameters);
	}
	return map;
}

export function lookupRuntimeMeta(id: string): RuntimeMetaShape | undefined {
	return buildRuntimeMetaMap()[id];
}

export function runtimeMetaManifest(): { guidMap: Record<string, RuntimeMetaManifestEntry> } {
	return {
		guidMap: buildRuntimeMetaMap() as unknown as Record<string, RuntimeMetaManifestEntry>
	};
}

function typeDefault(parameter: RuntimeMetaParameterShape): unknown {
	switch (parameter.type) {
		case 'boolean':
			return false;
		case 'number':
		case 'variable-number':
			return 0;
		case 'number[]':
		case 'string[]':
		case 'param-list':
		case 'repeatable-group':
			return [];
		case 'color':
			return 'ffffffff';
		case 'option':
			return parameter.options?.[0] ?? '';
		default:
			return '';
	}
}

function checkParameterValue(parameter: RuntimeMetaParameterShape, value: unknown): boolean {
	switch (parameter.type) {
		case 'boolean':
			return typeof value === 'boolean';
		case 'string':
		case 'keycode':
		case 'color':
			return typeof value === 'string';
		case 'number':
		case 'variable-number':
			return typeof value === 'number' || typeof value === 'string';
		case 'option':
			return parameter.options?.includes(value as string | number | boolean) ?? false;
		case 'number[]':
			return (
				Array.isArray(value) &&
				value.every((item) => typeof item === 'number' || typeof item === 'string')
			);
		case 'string[]':
			return Array.isArray(value) && value.every((item) => typeof item === 'string');
		case 'param-list':
		case 'repeatable-group':
			return Array.isArray(value);
		default:
			return value !== undefined && value !== null;
	}
}

export function reconstructRuntimeScript(script: {
	id: string;
	parameters?: Record<string, unknown> | null;
}): boolean {
	const meta = buildRuntimeMetaMap()[script.id];
	if (!meta) return false;
	const source = script.parameters ?? {};
	const next: Record<string, unknown> = {};
	let changed = false;
	for (const parameter of meta.parameters) {
		const raw = source[parameter.key];
		const value =
			raw !== undefined && raw !== null && checkParameterValue(parameter, raw)
				? raw
				: (parameter.value ?? typeDefault(parameter));
		next[parameter.key] = value;
		if (raw !== value) changed = true;
	}
	if (changed || Object.keys(source).length !== meta.parameters.length) {
		script.parameters = next;
		return true;
	}
	return false;
}

export function checkValidateRuntimeParameter(
	parameter: RuntimeMetaParameterShape,
	value: unknown
): boolean {
	if (!parameter.validate) return true;
	const validate = parameter.validate;
	if (validate.notEmpty && (value === '' || value == null)) return false;
	if (
		validate.minLength != null &&
		typeof value === 'string' &&
		value.length < validate.minLength
	) {
		return false;
	}
	if (
		validate.maxLength != null &&
		typeof value === 'string' &&
		value.length > validate.maxLength
	) {
		return false;
	}
	if (validate.pattern && typeof value === 'string' && !validate.pattern.test(value)) {
		return false;
	}
	return true;
}
