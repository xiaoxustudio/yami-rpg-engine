import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.ui-element-scripts',
	kind: 'script',
	template: 'template-arpg',
	displayName: 'UI Element Scripts',
	description: 'UI Element Scripts extension for template-arpg',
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
		'runtime.scripts': [
			{
				id: 'ca47167633407b36',
				title: 'Image - Scroll',
				description: 'Automatic image scrolling',
				role: 'ui',
				parameters: [
					{
						key: 'velocityX',
						type: 'number',
						title: 'Velocity X',
						default: 10
					},
					{
						key: 'velocityY',
						type: 'number',
						title: 'Velocity Y',
						default: 0
					}
				],
				script: 'Assets/Extensions/ui-element-scripts/Image_Scroll.ts',
				i18nKey: 'imageScroll'
			},
			{
				id: 'e0a9d9f1709b2096',
				title: 'Button - Hover Image Transition',
				description: 'Fade in and out when this button is selected in the latest focus.',
				role: 'ui',
				parameters: [
					{
						key: 'period',
						type: 'number',
						title: 'Period(ms)',
						minimum: 200,
						maximum: 4000,
						default: 640
					},
					{
						key: 'opacity',
						type: 'number',
						title: 'Opacity',
						minimum: 0,
						maximum: 1,
						default: 0.5
					}
				],
				script: 'Assets/Extensions/ui-element-scripts/Button_HoverImage_Transition.ts',
				i18nKey: 'buttonHoverImageTransition'
			},
			{
				id: '04b2af9e637269cc',
				title: 'Vertical Scroll Bar',
				role: 'ui',
				parameters: [
					{
						key: 'sensitivity',
						type: 'number',
						title: 'Sensitivity',
						minimum: 10,
						maximum: 500,
						default: 64
					}
				],
				script: 'Assets/Extensions/ui-element-scripts/Vertical Scroll Bar - Script.ts',
				i18nKey: 'verticalScrollBarScript'
			}
		]
	}
} satisfies PluginManifest;
