import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.map-marker',
	kind: 'runtime',
	template: 'template-arpg',
	displayName: 'Map Marker',
	description: 'Map Marker extension for template-arpg',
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
				id: 'bea0a4d7621c5076',
				title: 'Map Marker',
				description: 'Play a marker animation at the specified position',
				parameters: [
					{
						key: 'animationId',
						type: 'file',
						title: 'Pointer Animation',
						filter: 'animation',
						default: ''
					},
					{
						key: 'motion',
						type: 'enum',
						title: 'Motion',
						default: ''
					},
					{
						key: 'priority',
						type: 'number',
						title: 'Animation Priority',
						minimum: -4,
						maximum: 4,
						default: 0
					}
				],
				script: 'Assets/Extensions/map-marker/MapMarker.ts',
				version: '1.0',
				requires: [],
				i18nKey: 'mapMarker'
			}
		],
		'runtime.commands': [
			{
				id: '416c90ddca8ee448',
				title: 'Set Map Marker',
				description: 'A Command for Map Marker Plugin',
				parameters: [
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
					}
				],
				script: 'Assets/Extensions/map-marker/MapMarker.Command.ts',
				alias: '',
				keywords: 'setMapMarker',
				enabled: true,
				i18nKey: 'mapMarkerCommand'
			}
		]
	}
} satisfies PluginManifest;
