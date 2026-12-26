import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: '__PLUGIN_ID__',
	kind: 'command',
	template: '__PLUGIN_TEMPLATE_ID__',
	displayName: '__PLUGIN_NAME__',
	description: '__PLUGIN_DESCRIPTION__',
	author: '__PLUGIN_AUTHOR__',
	version: '0.1.0',
	engines: {
		editor: '^1.0.0',
		core: '^1.0.0',
		pluginApi: '^2.0.0'
	},
	devEntry: './src/index.ts',
	entries: {
		editor: './dist/editor.js'
	},
	contributes: {
		'runtime.commandGroups': [
			{
				id: '__PLUGIN_SCRIPT_ID__.commands',
				title: '__PLUGIN_NAME__',
				description: '__PLUGIN_DESCRIPTION__',
				commands: [
					{
						id: '__PLUGIN_SCRIPT_ID__',
						title: '__PLUGIN_NAME__',
						description: '__PLUGIN_DESCRIPTION__',
						script: 'Assets/Extensions/__PLUGIN_SLUG__/command.ts'
					}
				]
			}
		]
	}
} satisfies PluginManifest;
