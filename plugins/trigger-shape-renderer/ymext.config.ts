import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.trigger-shape-renderer',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Trigger Shape Renderer',
	description: 'Trigger Shape Renderer extension for template-arpg',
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
				id: '905fbd1443c9caf5',
				title: 'Trigger Shape Renderer',
				description: 'Debugging tool for drawing trigger shapes',
				parameters: [
					{
						key: 'state',
						type: 'option',
						title: 'Initial State',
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
						key: 'triggerShapeColor',
						type: 'color',
						title: 'Trigger Shape Color',
						default: '00ff00c0'
					},
					{
						key: 'actorAnchorColor',
						type: 'color',
						title: 'Actor Anchor Color',
						default: '00ff00c0'
					},
					{
						key: 'actorColliderColor',
						type: 'color',
						title: 'Actor Collider Color',
						default: '00ffff40'
					},
					{
						key: 'actorAnchorSize',
						type: 'number',
						title: 'Actor Anchor Size',
						minimum: 0.5,
						maximum: 4,
						default: 1
					}
				],
				script: 'Assets/Extensions/trigger-shape-renderer/TriggerShapeRenderer.ts',
				version: '1.1',
				requires: [],
				i18nKey: 'triggerShapeRenderer'
			}
		],
		'runtime.commands': [
			{
				id: '24087480f46b320c',
				title: 'Switch Trigger Shape Renderer',
				description: 'A Command for Trigger Shape Renderer Plugin',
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
				script: 'Assets/Extensions/trigger-shape-renderer/TriggerShapeRenderer.Command.ts',
				alias: '',
				keywords: 'switchTriggerShapeRenderer',
				enabled: true,
				i18nKey: 'triggerShapeRendererCommand'
			}
		]
	}
} satisfies PluginManifest;
