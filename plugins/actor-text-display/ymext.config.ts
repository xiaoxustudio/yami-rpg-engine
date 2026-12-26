import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.actor-text-display',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Actor Text Display',
	description: 'Actor Text Display extension for template-arpg',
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
				id: '51274497cfdf6459',
				title: 'Actor Text Display',
				description:
					'Render text content at the actor\'s location when the actor has a "Text Attribute" and is visible on the screen.',
				parameters: [
					{
						key: 'display',
						type: 'option',
						title: 'Display',
						description: 'Always show Text, or after an attack',
						default: 'auto-except-for-player-team',
						options: [
							{
								label: 'Always',
								value: 'always'
							},
							{
								label: 'Auto',
								value: 'auto'
							},
							{
								label: 'Auto except for player team',
								value: 'auto-except-for-player-team'
							},
							{
								label: 'In the Visible Range',
								value: 'in-the-visible-range'
							}
						]
					},
					{
						key: 'duration',
						type: 'number',
						title: 'Duration (ms)',
						description: 'The duration of the text displayed after being attacked',
						minimum: 1000,
						maximum: 60000,
						default: 10000
					},
					{
						key: 'range',
						type: 'number',
						title: 'Visible Range',
						description:
							'If the distance from the actor to the center of the camera is in the visible range, display the text',
						minimum: 0,
						maximum: 100,
						default: 10
					},
					{
						key: 'textAttr',
						type: 'attribute-key',
						title: 'Text Attribute',
						description: 'String: Display the text content at the actor location',
						filter: 'actor',
						default: ''
					},
					{
						key: 'template',
						type: 'string',
						title: 'Text Template',
						description:
							'Replace <content> with the read text when rendering text, can be set to empty string if not needed',
						default: '<size:12><outline:000000><content>'
					},
					{
						key: 'offsetY',
						type: 'number',
						title: 'Offset Y',
						description: 'Vertical offset distance of the text',
						minimum: -400,
						maximum: 400,
						default: -24
					}
				],
				script: 'Assets/Extensions/actor-text-display/ActorTextDisplay.ts',
				version: '1.4',
				requires: [],
				i18nKey: 'actorTextDisplay'
			}
		]
	}
} satisfies PluginManifest;
