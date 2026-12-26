import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.health-bar',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Health Bar',
	description: 'Health Bar extension for template-arpg',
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
				id: 'f0ee6c16284dcf99',
				title: 'Health Bar',
				description: 'Script methods:',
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
						key: 'display',
						type: 'option',
						title: 'Display',
						description: 'Always show health bar, or after an attack',
						default: 'auto-except-for-player-team',
						options: [
							{
								label: 'Enabled',
								value: 'always'
							},
							{
								label: 'Disabled',
								value: 'auto'
							},
							{
								label: 'auto-except-for-player-team',
								value: 'auto-except-for-player-team'
							},
							{
								label: 'in-the-visible-range',
								value: 'in-the-visible-range'
							}
						]
					},
					{
						key: 'duration',
						type: 'number',
						title: 'Duration (ms)',
						description:
							'The duration of the health bar displayed after being attacked',
						minimum: 1000,
						maximum: 60000,
						default: 10000
					},
					{
						key: 'range',
						type: 'number',
						title: 'Visible Range',
						description:
							'If the distance from the actor to the center of the camera is in the visible range, display the health bar',
						minimum: 0,
						maximum: 100,
						default: 10
					},
					{
						key: 'health',
						type: 'attribute',
						title: 'Health Key',
						description: "The attribute name of the actor's health",
						filter: 'actor',
						default: ''
					},
					{
						key: 'maxHealth',
						type: 'attribute',
						title: 'Max Health Key',
						description: "The attribute name of the actor's max health",
						filter: 'actor',
						default: ''
					},
					{
						key: 'specialBarEnabled',
						type: 'option',
						title: 'Special Health Bar',
						description: 'Toggle special health bar',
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
						key: 'specialAttr',
						type: 'attribute',
						title: 'Special Attr',
						description: 'The attribute name of the special actor',
						filter: 'actor',
						default: ''
					},
					{
						key: 'specialAttrValue',
						type: 'enum',
						title: 'Special Attr Value',
						description:
							'Show a special health bar if the value of special attribute is in this list',
						default: ''
					},
					{
						key: 'backgroundIdFriendly',
						type: 'file',
						title: 'BG Image (friendly)',
						filter: 'image',
						description: "Background image for the friendly actor's health bar",
						default: ''
					},
					{
						key: 'foregroundIdFriendly',
						type: 'file',
						title: 'FG Image (friendly)',
						filter: 'image',
						description: "Foreground image for the friendly actor's health bar",
						default: ''
					},
					{
						key: 'backgroundIdEnemy',
						type: 'file',
						title: 'BG Image (enemy)',
						filter: 'image',
						description: "Background image for the enemy actor's health bar",
						default: ''
					},
					{
						key: 'foregroundIdEnemy',
						type: 'file',
						title: 'FG Image (enemy)',
						filter: 'image',
						description: "Foreground image for the enemy actor's health bar",
						default: ''
					},
					{
						key: 'backgroundIdSpecial',
						type: 'file',
						title: 'BG Image (special)',
						filter: 'image',
						description: "Background image for the special actor's health bar",
						default: ''
					},
					{
						key: 'foregroundIdSpecial',
						type: 'file',
						title: 'FG Image (special)',
						filter: 'image',
						description: "Foreground image for the special actor's health bar",
						default: ''
					},
					{
						key: 'offsetY',
						type: 'number',
						title: 'Offset Y',
						description: 'The vertical offset distance of the health bar',
						default: -48
					},
					{
						key: 'scale',
						type: 'number',
						title: 'Scale',
						description: 'The scale Factor of the health bar',
						minimum: 0.1,
						maximum: 4,
						default: 1
					},
					{
						key: 'opacity',
						type: 'number',
						title: 'Opacity',
						description: 'The opacity of the health bar',
						minimum: 0,
						maximum: 1,
						default: 1
					}
				],
				script: 'Assets/Extensions/health-bar/HealthBar.ts',
				version: '1.4',
				requires: [],
				i18nKey: 'healthBar'
			}
		],
		'runtime.commands': [
			{
				id: '70f90f984b009277',
				title: 'Switch Health Bar',
				description: 'A Command for Health Bar Plugin',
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
				script: 'Assets/Extensions/health-bar/HealthBar.Command.ts',
				alias: '',
				keywords: 'switchHealthBar',
				enabled: true,
				i18nKey: 'healthBarCommand'
			}
		]
	}
} satisfies PluginManifest;
