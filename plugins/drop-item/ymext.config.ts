import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.drop-item',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Drop Item',
	description: 'Drop Item extension for template-arpg',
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
				id: '180a5e540780b997',
				title: 'Drop Item',
				description: 'Create dropped items or equipments in the scene',
				parameters: [
					{
						key: 'eventId',
						type: 'file',
						title: 'Picking Up Event',
						filter: 'event',
						default: ''
					},
					{
						key: 'animationId',
						type: 'file',
						title: 'Dropped Item Anim',
						filter: 'animation',
						default: ''
					},
					{
						key: 'showName',
						type: 'option',
						title: 'Show Name',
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
						key: 'nameAttr',
						type: 'attribute-key',
						title: 'Name Attr',
						filter: 'equipment',
						default: ''
					},
					{
						key: 'qualityKey',
						type: 'attribute-key',
						title: 'Quality Attr',
						filter: 'equipment',
						default: ''
					},
					{
						key: 'motionKey',
						type: 'attribute-key',
						title: 'Special Anim Motion',
						filter: 'item',
						default: ''
					},
					{
						key: 'defQuality',
						type: 'enum-value',
						title: 'Default Quality',
						default: ''
					},
					{
						key: 'iconLayer',
						type: 'string',
						title: 'Icon Layer Name',
						default: 'icon'
					},
					{
						key: 'formats',
						type: 'string[]',
						title: 'Name Format Map',
						default: [
							'common = <outline:000000><color:0>{name}',
							'rare = <outline:000000><color:1>{name}',
							'artifact = <outline:000000><color:2>{name}',
							'legendary = <outline:000000><color:3>{name}'
						]
					},
					{
						key: 'nameOffsetY',
						type: 'number',
						title: 'Name Offset Y',
						default: -16
					},
					{
						key: 'inventorySize',
						type: 'number',
						title: 'Inventory Size',
						minimum: 0,
						maximum: 1000,
						decimals: 0,
						default: 0
					},
					{
						key: 'dropRange',
						type: 'number',
						title: 'Drop Range',
						minimum: 0,
						maximum: 8,
						default: 2
					},
					{
						key: 'dropTime',
						type: 'number',
						title: 'Drop Time(ms)',
						minimum: 0,
						maximum: 1000,
						default: 333
					},
					{
						key: 'attractionDistance',
						type: 'number',
						title: 'Attraction Distance',
						minimum: 0,
						maximum: 32,
						default: 4
					},
					{
						key: 'initialSpeed',
						type: 'number',
						title: 'Initial Speed',
						minimum: 0,
						maximum: 32,
						default: 10
					},
					{
						key: 'acceleration',
						type: 'number',
						title: 'Acceleration',
						minimum: 0,
						maximum: 32,
						default: 20
					},
					{
						key: 'initialDelay',
						type: 'number',
						title: 'Initial Delay(ms)',
						minimum: 0,
						maximum: 10000,
						default: 1000
					},
					{
						key: 'lifeTime',
						type: 'number',
						title: 'Life Time(ms)',
						minimum: 0,
						maximum: 3600000,
						default: 0
					}
				],
				script: 'Assets/Extensions/drop-item/DropItem.ts',
				version: '1.2',
				requires: [],
				i18nKey: 'dropItem'
			}
		],
		'runtime.commands': [
			{
				id: '249c9c9d4de177c9',
				title: 'Drop Item',
				description: 'A command related to the drop item plugin',
				parameters: [
					{
						key: 'actor',
						type: 'option',
						title: 'Target Actor',
						options: [
							{
								label: 'Event Trigger Actor',
								value: 'trigger'
							},
							{
								label: 'Local Actor Variable',
								value: 'local'
							},
							{
								label: 'Global Actor Variable',
								value: 'global'
							}
						],
						default: 'trigger'
					},
					{
						key: 'localActorKey',
						type: 'string',
						title: 'Actor Key',
						default: ''
					},
					{
						key: 'globalActorKey',
						type: 'variable',
						title: 'Actor',
						default: ''
					},
					{
						key: 'type',
						type: 'option',
						title: 'Type',
						options: [
							{
								label: 'Event Trigger Actor',
								value: 'item'
							},
							{
								label: 'Local Actor Variable',
								value: 'equipment'
							}
						],
						default: 'item'
					},
					{
						key: 'itemId',
						type: 'file',
						title: 'Item',
						filter: 'item',
						default: ''
					},
					{
						key: 'equipmentId',
						type: 'file',
						title: 'Equipment',
						filter: 'equipment',
						default: ''
					},
					{
						key: 'min',
						type: 'number',
						title: 'Min Quantity',
						minimum: 1,
						maximum: 1000000000,
						decimals: 0,
						default: 1
					},
					{
						key: 'max',
						type: 'number',
						title: 'Max Quantity',
						minimum: 1,
						maximum: 1000000000,
						decimals: 0,
						default: 1
					},
					{
						key: 'dropRate',
						type: 'variable-number',
						title: 'Drop Rate',
						minimum: 0,
						maximum: 1,
						default: 1
					}
				],
				script: 'Assets/Extensions/drop-item/DropItem.Command.ts',
				alias: '',
				keywords: 'dropItem',
				enabled: true,
				i18nKey: 'dropItemCommand'
			}
		]
	}
} satisfies PluginManifest;
