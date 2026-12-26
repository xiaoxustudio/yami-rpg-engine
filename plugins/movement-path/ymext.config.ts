import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.movement-path',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Movement Path',
	description: 'Movement Path extension for template-arpg',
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
				id: 'c272524ebdfb8a4f',
				title: 'Movement Path',
				description: 'Debugging tool for drawing movement paths',
				parameters: [
					{
						key: 'state',
						type: 'option',
						title: 'Initial State',
						description: 'This plugin can be switched later by script',
						options: [
							{
								label: 'Enabled',
								value: 'enabled'
							},
							{
								label: 'Disabled',
								value: 'disabled'
							}
						],
						default: 'enabled'
					},
					{
						key: 'showObstacles',
						type: 'option',
						title: 'Show Obstacles',
						description: 'Renders terrains and actor obstacles',
						options: [
							{
								label: 'Enabled',
								value: true
							},
							{
								label: 'Disabled',
								value: false
							}
						],
						default: true
					},
					{
						key: 'obstacleColor',
						type: 'color',
						title: 'Actor Obstacle Color',
						description: 'The color of actor obstacles',
						default: 'ffff0040'
					},
					{
						key: 'waterColor',
						type: 'color',
						title: 'Water Terrain Color',
						description: 'The color of water terrains',
						default: '0000ff40'
					},
					{
						key: 'wallColor',
						type: 'color',
						title: 'Wall Terrain Color',
						description: 'The color of wall terrains',
						default: 'ff000040'
					},
					{
						key: 'movementPathColor',
						type: 'color',
						title: 'Movement Path Color',
						description: 'The color of movement path arrows',
						default: '00ff00c0'
					},
					{
						key: 'followingPathColor',
						type: 'color',
						title: 'Following Path Color',
						description: 'The color of following path arrows',
						default: 'ffff00c0'
					}
				],
				script: 'Assets/Extensions/movement-path/MovementPath.ts',
				version: '1.1',
				requires: [],
				i18nKey: 'movementPath'
			}
		],
		'runtime.commands': [
			{
				id: '64fc5a82cef100f5',
				title: 'Switch Movement Path',
				description: 'A Command for Movement Path Plugin',
				parameters: [
					{
						key: 'operation',
						type: 'option',
						title: 'Operation',
						options: [
							{
								label: 'Enable',
								value: 'enable'
							},
							{
								label: 'Disable',
								value: 'disable'
							},
							{
								label: 'Switch',
								value: 'switch'
							}
						],
						default: 'enable'
					}
				],
				script: 'Assets/Extensions/movement-path/MovementPath.Command.ts',
				alias: '',
				keywords: 'switchMovementPath',
				enabled: true,
				i18nKey: 'movementPathCommand'
			}
		]
	}
} satisfies PluginManifest;
