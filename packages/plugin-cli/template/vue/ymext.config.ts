import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: '__PLUGIN_ID__',
	kind: 'editor',
	displayName: '__PLUGIN_NAME__',
	description: '__PLUGIN_DESCRIPTION__',
	author: '__PLUGIN_AUTHOR__',
	version: '0.1.0',
	engines: {
		editor: '^1.0.0',
		core: '^1.0.0',
		pluginApi: '^2.0.0'
	},
	permissions: ['project:read'],
	activationEvents: ['onView:__PLUGIN_ID__.panel', 'onCommand:__PLUGIN_ID__.hello'],
	devEntry: './src/index.ts',
	entries: {
		editor: './dist/editor.js'
	},
	contributes: {
		commands: [
			{
				id: '__PLUGIN_ID__.hello',
				title: '__PLUGIN_NAME__: Say Hello'
			}
		],
		views: [
			{
				id: '__PLUGIN_ID__.panel',
				title: 'Hello Panel',
				location: 'panel',
				description: 'Scaffolded plugin view'
			}
		],
		settings: [
			{
				id: '__PLUGIN_ID__',
				title: '__PLUGIN_NAME__ Settings',
				schema: {
					type: 'object',
					properties: {
						greeting: {
							type: 'string',
							title: 'Greeting',
							default: 'Hello',
							placeholder: 'Hello'
						}
					}
				}
			}
		]
	}
} satisfies PluginManifest;
