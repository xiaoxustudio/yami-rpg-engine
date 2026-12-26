import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.exit-game',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Exit the Game',
	description: 'Exit the Game extension for template-arpg',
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
				id: 'bc72195fc998f0af',
				title: 'Exit the Game',
				description: 'For desktop application mode',
				alias: '',
				keywords: 'exitTheGame',
				parameters: [],
				script: 'Assets/Extensions/exit-game/ExitTheGame.Command.ts',
				enabled: true,
				i18nKey: 'exitTheGameCommand'
			}
		]
	}
} satisfies PluginManifest;
