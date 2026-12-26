import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.gamepad-vibration',
	kind: 'command',
	template: 'template-arpg',
	displayName: 'Gamepad Vibration',
	description: 'Gamepad Vibration extension for template-arpg',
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
				id: 'a04c0d2e54c10205',
				title: 'Gamepad Vibration',
				description:
					'This is an experimental technology that currently only works in the Chromium browser',
				alias: '',
				keywords: 'gamepadVibration',
				parameters: [
					{
						key: 'startDelay',
						type: 'number',
						title: 'Start Delay',
						description: 'The delay in milliseconds before the effect is started.',
						minimum: 0,
						maximum: 60000,
						default: 0
					},
					{
						key: 'duration',
						type: 'number',
						title: 'Duration',
						description: 'The duration of the effect in milliseconds.',
						minimum: 0,
						maximum: 60000,
						default: 1000
					},
					{
						key: 'weakMagnitude',
						type: 'number',
						title: 'Weak Magnitude',
						description:
							'Rumble intensity of the high-frequency (weak) rumble motors, normalized to the range between 0.0 and 1.0.',
						decimals: 4,
						minimum: 0,
						maximum: 1,
						default: 1
					},
					{
						key: 'strongMagnitude',
						type: 'number',
						title: 'Strong Magnitude',
						description:
							'Rumble intensity of the low-frequency (strong) rumble motors, normalized to the range between 0.0 and 1.0.',
						decimals: 4,
						minimum: 0,
						maximum: 1,
						default: 1
					}
				],
				script: 'Assets/Extensions/gamepad-vibration/GamepadVibration.Command.ts',
				enabled: true,
				i18nKey: 'gamepadVibrationCommand'
			}
		]
	}
} satisfies PluginManifest;
