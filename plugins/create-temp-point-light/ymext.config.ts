import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.create-temp-point-light',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Create Temp Point Light',
	description: 'Create Temp Point Light extension for template-arpg',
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
				id: 'f4b25e9faf168b8d',
				title: 'Create Temp Point Light',
				description: 'Render a point light at the location of the trigger',
				alias: '',
				keywords: 'createTempPointLight',
				parameters: [
					{
						key: 'mode',
						type: 'option',
						title: 'Mode',
						options: [
							{
								label: 'Specify Position',
								value: 'position'
							},
							{
								label: 'Bind Actor',
								value: 'actor'
							}
						],
						default: 'position'
					},
					{
						key: 'position',
						type: 'position-getter',
						title: 'Position',
						default: {
							getter: 'position',
							type: 'absolute',
							x: 0,
							y: 0
						}
					},
					{
						key: 'actor',
						type: 'actor-getter',
						title: 'Actor',
						default: {
							getter: 'actor',
							type: 'trigger'
						}
					},
					{
						key: 'lightColor',
						type: 'color',
						title: 'Light Color',
						default: 'ffffffff'
					},
					{
						key: 'lightRadius',
						type: 'number',
						title: 'Light Radius',
						minimum: 0,
						maximum: 100,
						default: 1
					},
					{
						key: 'intensity',
						type: 'number',
						title: 'Intensity',
						minimum: 0,
						maximum: 1,
						decimals: 4,
						default: 0
					},
					{
						key: 'direct',
						type: 'number',
						title: 'Direct Light Ratio',
						minimum: 0,
						maximum: 1,
						decimals: 4,
						default: 0.5
					},
					{
						key: 'duration',
						type: 'number',
						title: 'Duration (ms)',
						minimum: 1,
						maximum: 60000,
						default: 1000
					},
					{
						key: 'fadein',
						type: 'number',
						title: 'Fadein (ms)',
						minimum: 0,
						maximum: 10000,
						default: 0
					},
					{
						key: 'fadeout',
						type: 'number',
						title: 'Fadeout (ms)',
						minimum: 0,
						maximum: 10000,
						default: 0
					}
				],
				script: 'Assets/Extensions/create-temp-point-light/CreateTempPointLight.Command.ts',
				enabled: true,
				i18nKey: 'createTempPointLightCommand'
			}
		]
	}
} satisfies PluginManifest;
