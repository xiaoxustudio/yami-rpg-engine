import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.actor-lighting-system',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Actor Lighting System',
	description: 'Actor Lighting System extension for template-arpg',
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
				id: '2550bcb8a6e279ae',
				title: 'Actor Light System',
				description:
					'Render a point light when the actor has the "Light Radius" attribute and is visible on the screen.',
				parameters: [
					{
						key: 'lightColor',
						type: 'color',
						title: 'Default Light Color',
						default: 'ffffffff'
					},
					{
						key: 'lightColorAttr',
						type: 'attribute-key',
						title: 'Light Color',
						description: 'String: Insert <color:ffffff> tag via context menu',
						filter: 'actor',
						default: ''
					},
					{
						key: 'lightRadiusAttr',
						type: 'attribute-key',
						title: 'Light Radius',
						description: 'Number: Equal to the number of scene grids',
						filter: 'actor',
						default: ''
					},
					{
						key: 'intensity',
						type: 'number',
						title: 'Intensity',
						description: 'Affects the attenuation of light',
						minimum: 0,
						maximum: 1,
						decimals: 4,
						default: 0
					}
				],
				script: 'Assets/Extensions/actor-lighting-system/ActorLightSystem.ts',
				version: '1.1',
				requires: [],
				i18nKey: 'actorLightSystem'
			}
		]
	}
} satisfies PluginManifest;
