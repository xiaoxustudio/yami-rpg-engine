import type { RuntimePluginSchema } from '@yami/plugin-sdk';

export interface RuntimePluginPackage {
	schemaVersion: 1;
	plugins: RuntimePluginSchema[];
}

export function buildRuntimePluginPackage(plugins: RuntimePluginSchema[]): RuntimePluginPackage {
	return {
		schemaVersion: 1,
		plugins: plugins.map((plugin) => ({
			id: plugin.id,
			title: plugin.title,
			description: plugin.description,
			author: plugin.author,
			version: plugin.version,
			link: plugin.link,
			deprecated: plugin.deprecated,
			enabled: plugin.enabled,
			requires: plugin.requires,
			parameters: plugin.parameters,
			values: plugin.values,
			code: plugin.code
		}))
	};
}
