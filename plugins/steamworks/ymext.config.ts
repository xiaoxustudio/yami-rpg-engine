import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.steamworks',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Steamworks',
	description: 'Steamworks extension for template-arpg',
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
		'runtime.plugins': [
			{
				id: '2aafc4d56d4590d8',
				title: 'Steamworks',
				description: 'STEAM game platform API, including:',
				parameters: [
					{
						key: 'appId',
						type: 'number',
						title: 'App ID',
						description: 'The ID of your game in steamworks',
						minimum: 1,
						maximum: 100000000,
						default: 1
					},
					{
						key: 'verify',
						type: 'boolean',
						title: 'Verify App',
						description:
							'After deployment, if steam is not running or the game is not in the library, force quit the game.',
						default: true
					}
				],
				script: 'Assets/Extensions/steamworks/Steamworks.ts',
				version: '1.0.0',
				requires: [],
				i18nKey: 'steamworks'
			}
		],
		'runtime.commands': [
			{
				id: '9129c45f4cab8900',
				title: 'Steamworks API',
				description: 'A Command for Steamworks Plugin',
				parameters: [
					{
						key: 'operation',
						type: 'option',
						title: 'Operation',
						options: [
							{
								label: 'Activate Achievement',
								value: 'activate-achievement'
							},
							{
								label: 'Clear Achievement',
								value: 'clear-achievement'
							},
							{
								label: 'Is Achievement Activated',
								value: 'is-achievement-activated'
							},
							{
								label: 'Is App Installed',
								value: 'is-app-installed'
							},
							{
								label: 'Is Dlc Installed',
								value: 'is-dlc-installed'
							}
						],
						default: 'activate-achievement'
					},
					{
						key: 'achievementName',
						type: 'string',
						title: 'Achievement Name',
						description: 'The "API Name" of the achievement',
						default: ''
					},
					{
						key: 'appId',
						type: 'number',
						title: 'App/DLC ID',
						description: 'The ID of the application or DLC to be queried',
						minimum: 1,
						maximum: 100000000,
						default: 1
					},
					{
						key: 'queryResult',
						type: 'variable-setter',
						title: 'Query Result',
						description: 'Return type (Boolean)',
						default: {
							getter: 'variable',
							type: 'local',
							key: ''
						}
					}
				],
				script: 'Assets/Extensions/steamworks/Steamworks.Command.ts',
				alias: '',
				keywords: 'steamworks',
				enabled: true,
				i18nKey: 'steamworksCommand'
			}
		]
	}
} satisfies PluginManifest;
