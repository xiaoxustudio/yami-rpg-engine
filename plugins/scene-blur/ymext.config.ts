import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.scene-blur',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Scene Blur',
	description: 'Scene Blur extension for template-arpg',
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
				id: '78ad4052c278d184',
				title: 'Blurriness',
				alias: '',
				keywords: 'sceneBlur',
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
							}
						],
						default: 'enable'
					},
					{
						key: 'blurriness',
						type: 'number',
						title: 'Blurriness',
						minimum: 10,
						maximum: 20,
						default: 20
					},
					{
						key: 'easingId',
						type: 'easing',
						title: 'Easing',
						default: ''
					},
					{
						key: 'duration',
						type: 'number',
						title: 'Duration(ms)',
						minimum: 0,
						maximum: 1000,
						default: 500
					}
				],
				script: 'Assets/Extensions/scene-blur/SceneBlur.Command.ts',
				enabled: true,
				i18nKey: 'sceneBlurCommand'
			}
		]
	}
} satisfies PluginManifest;
