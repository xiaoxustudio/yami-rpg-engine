import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.set-display-mode',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Set Display Mode',
	description: 'Set Display Mode extension for template-arpg',
	author: '',
	version: '1.0.0',
	engines: {
		editor: '^1.0.0',
		core: '^1.0.0',
		pluginApi: '^2.0.0'
	},
	activationEvents: ['onTemplate:template-arpg'],
	devEntry: './src/index.ts',
	entries: {
		editor: './dist/editor.js'
	},
	contributes: {
		'runtime.commands': [
			{
				id: '980f97b3d02a6b0f',
				title: 'Set Display Mode',
				description: 'Set the display mode of the application',
				alias: '',
				keywords: 'setDisplayMode',
				parameters: [
					{
						key: 'display',
						type: 'option',
						title: 'Display',
						options: [
							{
								label: 'Windowed',
								value: 'windowed'
							},
							{
								label: 'Maximized',
								value: 'maximized'
							},
							{
								label: 'Fullscreen',
								value: 'fullscreen'
							}
						],
						default: 'windowed'
					}
				],
				script: 'Assets/Extensions/set-display-mode/SetDisplayMode.Command.ts',
				enabled: true,
				i18nKey: 'setDisplayModeCommand'
			}
		]
	}
} satisfies PluginManifest;
