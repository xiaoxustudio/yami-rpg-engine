import type {
	RuntimeParameterOption,
	RuntimeParameterSchema,
	RuntimePluginSchema
} from '@open-yami/plugin-sdk';

export interface RuntimeParameterSource {
	key: string;
	type: string;
	value?: unknown;
	group?: string | null;
	options?: Array<string | number | boolean>;
	dataItems?: Array<{ name: string; value: unknown }>;
	min?: number;
	max?: number;
	decimals?: number;
	filter?: string;
	repeatableGroup?: { parameters: RuntimeParameterSource[] };
	alias?: string;
	desc?: string;
	placeholder?: string;
	readonly?: boolean;
	hidden?: boolean;
	validate?: {
		pattern?: RegExp | null;
		notEmpty?: boolean | null;
		minLength?: number;
		maxLength?: number;
	};
	[k: string]: unknown;
}

export interface RuntimePluginMetaSource {
	overview?: {
		requires?: Array<{ plugin: string; version: string }>;
		plugin?: string;
		author?: string;
		link?: string;
		version?: string;
		deprecated?: string | boolean;
		desc?: string;
		code?: string;
	};
	parameters?: RuntimeParameterSource[];
}

export interface RuntimePluginItemSource {
	id: string;
	enabled?: boolean;
	parameters?: Record<string, unknown>;
}

function parameterOptions(parameter: RuntimeParameterSource): RuntimeParameterOption[] | undefined {
	if (Array.isArray(parameter.dataItems) && parameter.dataItems.length > 0) {
		return parameter.dataItems.map((item) => ({
			label: item.name,
			value: item.value as string | number | boolean
		}));
	}
	if (Array.isArray(parameter.options) && parameter.options.length > 0) {
		return parameter.options.map((value) => ({
			label: String(value),
			value
		}));
	}
	return undefined;
}

export function parameterToRuntimeSchema(
	parameter: RuntimeParameterSource
): RuntimeParameterSchema {
	const schema: RuntimeParameterSchema = {
		key: parameter.key,
		type: parameter.type,
		title: parameter.alias ?? parameter.key,
		description: parameter.desc,
		group: parameter.group ?? null,
		alias: parameter.alias,
		default: parameter.value,
		value: parameter.value,
		options: parameterOptions(parameter),
		minimum: parameter.min,
		maximum: parameter.max,
		decimals: parameter.decimals,
		pattern: parameter.validate?.pattern?.source,
		required: parameter.validate?.notEmpty ?? undefined,
		minLength: parameter.validate?.minLength,
		maxLength: parameter.validate?.maxLength,
		readonly: parameter.readonly,
		hidden: parameter.hidden,
		placeholder: parameter.placeholder,
		filter: parameter.filter
	};
	if (parameter.type.endsWith('[]') || parameter.type === 'repeatable-group') {
		schema.itemType = parameter.type.endsWith('[]')
			? parameter.type.slice(0, -2)
			: 'repeatable-group';
	}
	if (parameter.repeatableGroup && Array.isArray(parameter.repeatableGroup.parameters)) {
		schema.repeatableGroup = {
			parameters: parameter.repeatableGroup.parameters.map(parameterToRuntimeSchema)
		};
	}
	return schema;
}

export function metaToRuntimePlugin(input: {
	item: RuntimePluginItemSource;
	meta?: RuntimePluginMetaSource | null;
	title?: string;
	order?: number;
}): RuntimePluginSchema {
	const { item, meta } = input;
	const overview = meta?.overview ?? {};
	const parameters = (meta?.parameters ?? []).map(parameterToRuntimeSchema);
	const plugin: RuntimePluginSchema = {
		id: item.id,
		title: input.title ?? item.id,
		description: overview.desc,
		author: overview.author,
		version: overview.version,
		link: overview.link,
		deprecated: overview.deprecated,
		enabled: item.enabled !== false,
		requires: (overview.requires ?? []).map((requirement) => ({
			id: requirement.plugin,
			version: requirement.version
		})),
		parameters,
		values: item.parameters ? { ...item.parameters } : {},
		code: overview.code,
		order: input.order
	};
	if (overview.plugin) plugin.title = overview.plugin;
	return plugin;
}

export interface RuntimeFieldDescriptor {
	key: string;
	kind: 'string' | 'number' | 'boolean' | 'select' | 'color' | 'param-list' | 'custom';
	title: string;
	description?: string;
	default?: unknown;
	options?: RuntimeParameterOption[];
	minimum?: number;
	maximum?: number;
	step?: number;
	decimals?: number;
	placeholder?: string;
	fieldType?: string;
	readonly?: boolean;
}

export function parameterToFieldDescriptor(
	parameter: RuntimeParameterSchema
): RuntimeFieldDescriptor {
	const descriptor: RuntimeFieldDescriptor = {
		key: parameter.key,
		kind: 'custom',
		title: parameter.title ?? parameter.alias ?? parameter.key,
		description: parameter.description,
		default: parameter.value ?? parameter.default,
		readonly: parameter.readonly === true,
		placeholder: parameter.placeholder
	};
	switch (parameter.type) {
		case 'boolean':
			descriptor.kind = 'boolean';
			descriptor.default = (parameter.value ?? parameter.default) === true;
			break;
		case 'number':
		case 'variable-number':
			descriptor.kind = 'number';
			descriptor.minimum = parameter.minimum;
			descriptor.maximum = parameter.maximum;
			descriptor.step =
				parameter.step ??
				(parameter.decimals !== undefined ? 1 / 10 ** parameter.decimals : undefined);
			descriptor.decimals = parameter.decimals;
			break;
		case 'option':
			descriptor.kind = 'select';
			descriptor.options = parameter.options;
			break;
		case 'color':
			descriptor.kind = 'color';
			break;
		case 'param-list':
			descriptor.kind = 'param-list';
			descriptor.default = Array.isArray(parameter.value) ? parameter.value : [];
			break;
		case 'string':
		case 'keycode':
		case 'file':
		case 'variable':
		case 'attribute':
		case 'attribute-key':
		case 'attribute-group':
		case 'enum':
		case 'enum-value':
		case 'enum-group':
			descriptor.kind = 'string';
			break;
		default:
			descriptor.kind = 'custom';
			descriptor.fieldType = parameter.type;
	}
	return descriptor;
}
