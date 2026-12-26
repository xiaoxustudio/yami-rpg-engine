import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.camera-smooth-follow',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Smooth Camera Follow',
	description: 'Smooth Camera Follow extension for template-arpg',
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
				id: '9c75586916ab9a5b',
				title: 'Smooth Camera Follow',
				parameters: [
					{
						key: 'smoothFactor',
						type: 'number',
						title: 'Smooth Factor',
						minimum: 1,
						maximum: 4,
						default: 2
					}
				],
				script: 'Assets/Extensions/camera-smooth-follow/SmoothCameraFollow.ts',
				version: '1.0',
				requires: [],
				i18nKey: 'smoothCameraFollow'
			}
		]
	}
} satisfies PluginManifest;
