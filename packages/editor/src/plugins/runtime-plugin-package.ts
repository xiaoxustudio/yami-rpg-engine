import type {
	RuntimeCommandGroupSchema,
	RuntimeCommandSchema,
	RuntimePluginSchema,
	RuntimeScriptSchema
} from '@open-yami/plugin-sdk';

export interface RuntimePluginPackage {
	schemaVersion: 2;
	template: string;
	plugins: RuntimePluginSchema[];
	commands: RuntimeCommandSchema[];
	commandGroups: RuntimeCommandGroupSchema[];
	scripts: RuntimeScriptSchema[];
}

export function buildRuntimePluginPackage(input: {
	plugins: RuntimePluginSchema[];
	commands: RuntimeCommandSchema[];
	commandGroups?: RuntimeCommandGroupSchema[];
	scripts: RuntimeScriptSchema[];
}): RuntimePluginPackage {
	const template =
		input.plugins[0]?.template ??
		input.commands[0]?.template ??
		input.commandGroups?.[0]?.template ??
		input.scripts[0]?.template ??
		'';
	return {
		schemaVersion: 2,
		template,
		plugins: input.plugins.map((plugin) => ({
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
			code: plugin.code,
			template: plugin.template,
			script: plugin.script,
			files: plugin.files
		})),
		commands: input.commands.map((command) => ({
			id: command.id,
			title: command.title,
			description: command.description,
			pluginId: command.pluginId,
			groupId: command.groupId,
			parameters: command.parameters,
			order: command.order,
			template: command.template,
			alias: command.alias,
			keywords: command.keywords,
			code: command.code,
			script: command.script,
			enabled: command.enabled
		})),
		commandGroups: (input.commandGroups ?? []).map((group) => ({
			id: group.id,
			title: group.title,
			description: group.description,
			order: group.order,
			template: group.template
		})),
		scripts: input.scripts.map((script) => ({
			id: script.id,
			title: script.title,
			description: script.description,
			role: script.role,
			script: script.script,
			code: script.code,
			template: script.template,
			order: script.order,
			parameters: script.parameters
		}))
	};
}
