import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.flash-effect',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Flash Effect',
	description: 'Flash Effect extension for template-arpg',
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
				id: '2f719d2d4b4cc48a',
				title: 'Flash Effect',
				description: 'Used to show the effect of damage to the actor',
				parameters: [
					{
						key: 'red',
						type: 'number',
						title: 'Tint - Red',
						minimum: -255,
						maximum: 255,
						decimals: 0,
						default: 100
					},
					{
						key: 'green',
						type: 'number',
						title: 'Tint - Green',
						minimum: -255,
						maximum: 255,
						decimals: 0,
						default: 100
					},
					{
						key: 'blue',
						type: 'number',
						title: 'Tint - Blue',
						minimum: -255,
						maximum: 255,
						decimals: 0,
						default: 100
					},
					{
						key: 'gray',
						type: 'number',
						title: 'Tint - Gray',
						minimum: 0,
						maximum: 255,
						decimals: 0,
						default: 0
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
						default: 200
					}
				],
				script: 'Assets/Extensions/flash-effect/FlashEffect.ts',
				version: '1.0',
				requires: [],
				i18nKey: 'flashEffect'
			}
		],
		'runtime.commands': [
			{
				id: 'd0570fb007a2bef5',
				title: 'Play Flash Effect',
				description: 'A Command for Flash Effect Plugin',
				parameters: [
					{
						key: 'actor',
						type: 'option',
						title: 'Target Actor',
						options: [
							{
								label: 'Trigger Actor',
								value: 'trigger'
							},
							{
								label: 'Skill Caster',
								value: 'caster'
							},
							{
								label: 'Local Variable',
								value: 'local'
							},
							{
								label: 'Global Variable',
								value: 'global'
							}
						],
						default: 'trigger'
					},
					{
						key: 'localActorKey',
						type: 'string',
						title: 'Actor Variable',
						default: ''
					},
					{
						key: 'globalActorKey',
						type: 'variable',
						title: 'Actor Variable',
						default: ''
					}
				],
				script: 'Assets/Extensions/flash-effect/FlashEffect.Command.ts',
				alias: '',
				keywords: 'playFlashEffect',
				enabled: true,
				i18nKey: 'flashEffectCommand'
			}
		]
	}
} satisfies PluginManifest;
