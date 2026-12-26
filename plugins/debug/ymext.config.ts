import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.debug',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Debug',
	description: 'Debug extension for template-arpg',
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
				id: 'ab2766d247b75dbf',
				title: 'Debug',
				description: 'Output variable information for inspection',
				alias: '',
				keywords: 'debug',
				parameters: [
					{
						key: 'operation',
						type: 'option',
						title: 'Operation',
						options: [
							{
								label: 'Output (Text)',
								value: 'output-text'
							},
							{
								label: 'Output (All local variables)',
								value: 'output-local'
							},
							{
								label: 'Output (variable)',
								value: 'output-variable'
							},
							{
								label: 'Output (Actor data)',
								value: 'output-actor'
							},
							{
								label: 'Output (Skill data)',
								value: 'output-skill'
							},
							{
								label: 'Output (State data)',
								value: 'output-state'
							},
							{
								label: 'Output (Equipment data)',
								value: 'output-equipment'
							},
							{
								label: 'Output (Item data)',
								value: 'output-item'
							},
							{
								label: 'Output (Element data)',
								value: 'output-element'
							}
						],
						default: 'output-text'
					},
					{
						key: 'text',
						type: 'string',
						title: 'Text',
						default: ''
					},
					{
						key: 'variable',
						type: 'variable-getter',
						title: 'Variable',
						default: {
							getter: 'variable',
							type: 'local',
							key: ''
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
						key: 'actorData',
						type: 'option',
						title: 'Output',
						options: [
							{
								label: 'Output (Text)',
								value: 'instance'
							},
							{
								label: 'Output (All local variables)',
								value: 'attributes'
							},
							{
								label: 'Output (variable)',
								value: 'attribute'
							}
						],
						default: 'instance'
					},
					{
						key: 'actorAttr',
						type: 'attribute-key',
						title: 'Attribute',
						filter: 'actor',
						default: ''
					},
					{
						key: 'skill',
						type: 'skill-getter',
						title: 'Skill',
						default: {
							getter: 'skill',
							type: 'trigger'
						}
					},
					{
						key: 'skillData',
						type: 'option',
						title: 'Output',
						options: [
							{
								label: 'Output (Text)',
								value: 'instance'
							},
							{
								label: 'Output (All local variables)',
								value: 'attributes'
							},
							{
								label: 'Output (variable)',
								value: 'attribute'
							}
						],
						default: 'instance'
					},
					{
						key: 'skillAttr',
						type: 'attribute-key',
						title: 'Attribute',
						filter: 'skill',
						default: ''
					},
					{
						key: 'state',
						type: 'state-getter',
						title: 'State',
						default: {
							getter: 'state',
							type: 'trigger'
						}
					},
					{
						key: 'stateData',
						type: 'option',
						title: 'Output',
						options: [
							{
								label: 'Output (Text)',
								value: 'instance'
							},
							{
								label: 'Output (All local variables)',
								value: 'attributes'
							},
							{
								label: 'Output (variable)',
								value: 'attribute'
							}
						],
						default: 'instance'
					},
					{
						key: 'stateAttr',
						type: 'attribute-key',
						title: 'Attribute',
						filter: 'state',
						default: ''
					},
					{
						key: 'equipment',
						type: 'equipment-getter',
						title: 'Equipment',
						default: {
							getter: 'equipment',
							type: 'trigger'
						}
					},
					{
						key: 'equipmentData',
						type: 'option',
						title: 'Output',
						options: [
							{
								label: 'Output (Text)',
								value: 'instance'
							},
							{
								label: 'Output (All local variables)',
								value: 'attributes'
							},
							{
								label: 'Output (variable)',
								value: 'attribute'
							}
						],
						default: 'instance'
					},
					{
						key: 'equipmentAttr',
						type: 'attribute-key',
						title: 'Attribute',
						filter: 'equipment',
						default: ''
					},
					{
						key: 'item',
						type: 'item-getter',
						title: 'Item',
						default: {
							getter: 'item',
							type: 'trigger'
						}
					},
					{
						key: 'itemData',
						type: 'option',
						title: 'Output',
						options: [
							{
								label: 'Output (Text)',
								value: 'instance'
							},
							{
								label: 'Output (All local variables)',
								value: 'attributes'
							},
							{
								label: 'Output (variable)',
								value: 'attribute'
							}
						],
						default: 'instance'
					},
					{
						key: 'itemAttr',
						type: 'attribute-key',
						title: 'Attribute',
						filter: 'item',
						default: ''
					},
					{
						key: 'element',
						type: 'element-getter',
						title: 'Element',
						default: {
							getter: 'element',
							type: 'trigger'
						}
					},
					{
						key: 'elementData',
						type: 'option',
						title: 'Output',
						options: [
							{
								label: 'Output (Text)',
								value: 'instance'
							},
							{
								label: 'Output (All local variables)',
								value: 'attributes'
							},
							{
								label: 'Output (variable)',
								value: 'attribute'
							}
						],
						default: 'instance'
					},
					{
						key: 'elementAttr',
						type: 'attribute-key',
						title: 'Attribute',
						filter: 'element',
						default: ''
					}
				],
				script: 'Assets/Extensions/debug/Debug.Command.ts',
				enabled: true,
				i18nKey: 'debugCommand'
			}
		]
	}
} satisfies PluginManifest;
