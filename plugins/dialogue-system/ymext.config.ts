import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.dialogue-system',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Dialogue System',
	description: 'Dialogue System extension for template-arpg',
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
				id: 'aa20eb36e72e9e90',
				title: 'Actor Dialogue System',
				description:
					'Methods:\nPluginManager.DialogueSystem.enable()\nPluginManager.DialogueSystem.disable()\nPluginManager.DialogueSystem.talk(x, y)',
				parameters: [
					{
						key: 'state',
						type: 'option',
						title: 'State',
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
						key: 'dialogueEvent',
						type: 'enum-value',
						title: 'Dialogue Event',
						filter: 'actor-event',
						default: ''
					},
					{
						key: 'switchToPreventDialog',
						type: 'attribute-key',
						title: 'Switch to Prevent Dialog',
						filter: 'actor',
						default: ''
					},
					{
						key: 'triggerDistance',
						type: 'number',
						title: 'Trigger Distance',
						minimum: 0.1,
						maximum: 4,
						default: 0.1
					},
					{
						key: 'triggerKey',
						type: 'keycode',
						title: 'Trigger Key',
						default: 'Enter'
					},
					{
						key: 'selectionTop',
						type: 'number',
						title: 'Selection Top',
						minimum: 0,
						maximum: 4,
						default: 0
					},
					{
						key: 'selectionLeft',
						type: 'number',
						title: 'Selection Left',
						minimum: 0,
						maximum: 4,
						default: 0
					},
					{
						key: 'selectionRight',
						type: 'number',
						title: 'Selection Right',
						minimum: 0,
						maximum: 4,
						default: 0
					},
					{
						key: 'selectionBottom',
						type: 'number',
						title: 'Selection Bottom',
						minimum: 0,
						maximum: 4,
						default: 0
					},
					{
						key: 'outlineColor',
						type: 'color',
						title: 'Outline Color',
						default: 'ffff00ff'
					}
				],
				script: 'Assets/Extensions/dialogue-system/DialogueSystem.ts',
				version: '1.0',
				requires: [],
				i18nKey: 'dialogueSystem'
			}
		],
		'runtime.commands': [
			{
				id: 'ed78b4463988fe8a',
				title: 'Dialogue System',
				description: 'A Command for Dialogue System Plugin',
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
								label: 'Talk to an Actor',
								value: 'talk'
							}
						],
						default: 'enable'
					},
					{
						key: 'position',
						type: 'position-getter',
						title: 'Target Position',
						default: {
							getter: 'position',
							type: 'absolute',
							x: 0,
							y: 0
						}
					},
					{
						key: 'result',
						type: 'variable-setter',
						title: 'Result Variable',
						description: 'true: succeeded',
						default: {
							getter: 'variable',
							type: 'local',
							key: ''
						}
					}
				],
				script: 'Assets/Extensions/dialogue-system/DialogueSystem.Command.ts',
				alias: '',
				keywords: 'dialogueSystem',
				enabled: true,
				i18nKey: 'dialogueSystemCommand'
			}
		]
	}
} satisfies PluginManifest;
