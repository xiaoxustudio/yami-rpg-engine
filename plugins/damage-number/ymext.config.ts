import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.damage-number',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Damage Number',
	description: 'Damage Number extension for template-arpg',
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
				id: 'ad08a4def6200207',
				title: 'Damage Number',
				description: 'Pop up floating damage numbers',
				parameters: [
					{
						key: 'startXMean',
						type: 'number',
						title: 'Start X',
						description: 'Horizontal position relative to target object',
						minimum: -100,
						maximum: 100,
						default: 0
					},
					{
						key: 'startYMean',
						type: 'number',
						title: 'Start Y',
						description: 'Vertical position relative to target object',
						minimum: -100,
						maximum: 100,
						default: 0
					},
					{
						key: 'startXDev',
						type: 'number',
						title: 'Start X Dev',
						description:
							'Maximum random horizontal offset distance from start position',
						minimum: -100,
						maximum: 100,
						default: 10
					},
					{
						key: 'startYDev',
						type: 'number',
						title: 'Start Y Dev',
						description: 'Maximum random vertical offset distance from start position',
						minimum: -100,
						maximum: 100,
						default: 10
					},
					{
						key: 'translationXMean',
						type: 'number',
						title: 'Translation X',
						description: 'Horizontal translation distance from start to end',
						minimum: -100,
						maximum: 100,
						default: 12
					},
					{
						key: 'translationYMean',
						type: 'number',
						title: 'Translation Y',
						description: 'Vertical translation distance from start to end',
						minimum: -100,
						maximum: 100,
						default: -24
					},
					{
						key: 'translationXDev',
						type: 'number',
						title: 'Translation X Dev',
						description: 'Maximum random horizontal offset distance for translation',
						minimum: -100,
						maximum: 100,
						default: 10
					},
					{
						key: 'translationYDev',
						type: 'number',
						title: 'Translation Y Dev',
						description: 'Maximum random vertical offset distance for translation',
						minimum: -100,
						maximum: 100,
						default: 10
					},
					{
						key: 'startScale',
						type: 'number',
						title: 'Start Scale',
						description: 'Scale of damage numbers at start',
						minimum: 0,
						maximum: 4,
						default: 1
					},
					{
						key: 'endScale',
						type: 'number',
						title: 'End Scale',
						description: 'Scale of damage numbers at the end',
						minimum: 0,
						maximum: 4,
						default: 1
					},
					{
						key: 'startOpacity',
						type: 'number',
						title: 'Start Opacity',
						description: 'Opacity of damage numbers at start',
						minimum: 0,
						maximum: 10,
						default: 1
					},
					{
						key: 'endOpacity',
						type: 'number',
						title: 'End Opacity',
						description: 'Opacity of damage numbers at the end',
						minimum: 0,
						maximum: 10,
						default: 0.75
					},
					{
						key: 'xEasingId',
						type: 'easing',
						title: 'X Easing',
						description: 'Horizontal movement transition of damage numbers',
						default: ''
					},
					{
						key: 'yEasingId',
						type: 'easing',
						title: 'Y Easing',
						description: 'Vertical movement transition of damage numbers',
						default: ''
					},
					{
						key: 'scaleEasingId',
						type: 'easing',
						title: 'Scale Easing',
						description: 'Scaling transition of damage numbers',
						default: ''
					},
					{
						key: 'opacityEasingId',
						type: 'easing',
						title: 'Opacity Easing',
						description: 'Opacity transition of damage numbers',
						default: ''
					},
					{
						key: 'duration',
						type: 'number',
						title: 'Duration (ms)',
						description:
							'The elapsed time between the numbers being popped and disappearing',
						minimum: 100,
						maximum: 10000,
						default: 800
					},
					{
						key: 'numberImage0',
						type: 'file',
						title: 'Sprite Image 0',
						filter: 'image',
						description: 'Used for damage numbers of style [0]',
						default: ''
					},
					{
						key: 'numberImage1',
						type: 'file',
						title: 'Sprite Image 1',
						filter: 'image',
						description: 'Used for damage numbers of style [1]',
						default: ''
					},
					{
						key: 'numberImage2',
						type: 'file',
						title: 'Sprite Image 2',
						filter: 'image',
						description: 'Used for damage numbers of style [2]',
						default: ''
					},
					{
						key: 'numberImage3',
						type: 'file',
						title: 'Sprite Image 3',
						filter: 'image',
						description: 'Used for damage numbers of style [3]',
						default: ''
					},
					{
						key: 'numberImage4',
						type: 'file',
						title: 'Sprite Image 4',
						filter: 'image',
						description: 'Used for damage numbers of style [4]',
						default: ''
					},
					{
						key: 'numberImage5',
						type: 'file',
						title: 'Sprite Image 5',
						filter: 'image',
						description: 'Used for damage numbers of style [5]',
						default: ''
					}
				],
				script: 'Assets/Extensions/damage-number/DamageNumber.ts',
				version: '1.0',
				requires: [],
				i18nKey: 'damageNumber'
			}
		],
		'runtime.commands': [
			{
				id: '5fda2218f2770caf',
				title: 'Popup Damage Number',
				description: 'A Command for Damage Number Plugin',
				parameters: [
					{
						key: 'actor',
						type: 'actor-getter',
						title: 'Target Actor',
						default: {
							getter: 'actor',
							type: 'trigger'
						}
					},
					{
						key: 'style',
						type: 'option',
						title: 'Style',
						options: [
							{
								label: '0',
								value: 0
							},
							{
								label: '1',
								value: 1
							},
							{
								label: '2',
								value: 2
							},
							{
								label: '3',
								value: 3
							},
							{
								label: '4',
								value: 4
							},
							{
								label: '5',
								value: 5
							}
						],
						default: 0
					},
					{
						key: 'damage',
						type: 'variable-number',
						title: 'Damage Value',
						default: 0
					}
				],
				script: 'Assets/Extensions/damage-number/DamageNumber.Command.ts',
				alias: '',
				keywords: 'popupDamageNumber',
				enabled: true,
				i18nKey: 'damageNumberCommand'
			}
		]
	}
} satisfies PluginManifest;
