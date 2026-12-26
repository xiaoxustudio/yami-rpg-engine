import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'template-arpg.scene-object-scripts',
	kind: 'script',
	template: 'template-arpg',
	displayName: 'Scene Object Scripts',
	description: 'Scene Object Scripts extension for template-arpg',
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
				id: 'a078df496c5e52e7',
				title: 'Light - Follow Actor',
				role: 'scene',
				parameters: [
					{
						key: 'actor',
						type: 'actor',
						title: 'Actor',
						default: ''
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Light_FollowActor.ts',
				i18nKey: 'lightFollowActor'
			},
			{
				id: 'f8d98d5c407a7b96',
				title: 'Actor - Charger',
				description: 'Regenerate the numeric attribute for an actor',
				role: 'scene',
				parameters: [
					{
						key: 'currentKey',
						type: 'attribute-key',
						title: 'Target Attribute',
						description: 'This attribute will automatically increase every frame',
						filter: 'actor',
						default: ''
					},
					{
						key: 'maximumKey',
						type: 'attribute-key',
						title: 'Maximum Attribute',
						description: 'Limits the maximum value of the target attribute',
						filter: 'actor',
						default: ''
					},
					{
						key: 'speedKey',
						type: 'attribute-key',
						title: 'Charging Speed',
						description: 'Determines the amount of increase per second',
						filter: 'actor',
						default: ''
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Actor_Charger.ts',
				i18nKey: 'actorCharger'
			},
			{
				id: '9219becd88ad0d59',
				title: 'Trigger - Animation Tint',
				role: 'scene',
				parameters: [
					{
						key: 'minRed',
						type: 'number',
						title: 'Min Red',
						minimum: -255,
						maximum: 255,
						default: 0
					},
					{
						key: 'maxRed',
						type: 'number',
						title: 'Max Red',
						minimum: -255,
						maximum: 255,
						default: 0
					},
					{
						key: 'minGreen',
						type: 'number',
						title: 'Min Green',
						minimum: -255,
						maximum: 255,
						default: 0
					},
					{
						key: 'maxGreen',
						type: 'number',
						title: 'Max Green',
						minimum: -255,
						maximum: 255,
						default: 0
					},
					{
						key: 'minBlue',
						type: 'number',
						title: 'Min Blue',
						minimum: -255,
						maximum: 255,
						default: 0
					},
					{
						key: 'maxBlue',
						type: 'number',
						title: 'Max Blue',
						minimum: -255,
						maximum: 255,
						default: 0
					},
					{
						key: 'minGray',
						type: 'number',
						title: 'Min Gray',
						minimum: 0,
						maximum: 255,
						default: 0
					},
					{
						key: 'maxGray',
						type: 'number',
						title: 'Max Gray',
						minimum: 0,
						maximum: 255,
						default: 0
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_AnimTint.ts',
				i18nKey: 'triggerAnimTint'
			},
			{
				id: '1d9044015c233aaf',
				title: 'Trigger - Rebound on Hit Walls',
				role: 'scene',
				parameters: [],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_ReboundOnHitWalls.ts',
				i18nKey: 'triggerReboundOnHitWalls'
			},
			{
				id: '4acd97b2c159796f',
				title: 'Trigger - Point Light',
				description: 'Render a point light at the location of the trigger',
				role: 'scene',
				parameters: [
					{
						key: 'lightColor',
						type: 'color',
						title: 'Light Color',
						default: 'ffffffff'
					},
					{
						key: 'lightRadius',
						type: 'number',
						title: 'Light Radius',
						minimum: 0,
						maximum: 100,
						default: 1
					},
					{
						key: 'intensity',
						type: 'number',
						title: 'Intensity',
						minimum: 0,
						maximum: 1,
						decimals: 4,
						default: 0
					},
					{
						key: 'direct',
						type: 'number',
						title: 'Direct Light Ratio',
						minimum: 0,
						maximum: 1,
						decimals: 4,
						default: 0.25
					},
					{
						key: 'fadein',
						type: 'number',
						title: 'Fadein (ms)',
						minimum: 0,
						maximum: 10000,
						default: 0
					},
					{
						key: 'fadeout',
						type: 'number',
						title: 'Fadeout (ms)',
						minimum: 0,
						maximum: 10000,
						default: 0
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_PointLight.ts',
				i18nKey: 'triggerPointLight'
			},
			{
				id: 'c5c6d838fb26afda',
				title: 'Trigger - Bind Caster',
				description: 'Always in the same position as the skill casting actor',
				role: 'scene',
				parameters: [],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_BindCasterActor.ts',
				i18nKey: 'triggerBindCasterActor'
			},
			{
				id: 'dff6b51e230af1d3',
				title: 'Trigger: Rotate Around the Caster',
				role: 'scene',
				parameters: [
					{
						key: 'angularSpeed',
						type: 'number',
						title: 'Angular Speed',
						minimum: -3600,
						maximum: 3600,
						default: 90
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_RotateAroundTheCaster.ts',
				i18nKey: 'triggerRotateAroundTheCaster'
			},
			{
				id: '720160a78c089a18',
				title: 'Trigger - Tracker',
				description: 'Automatically find and follow nearby targets',
				role: 'scene',
				parameters: [
					{
						key: 'range',
						type: 'number',
						title: 'Detection Range',
						minimum: 1,
						maximum: 100,
						default: 10
					},
					{
						key: 'angularSpeed',
						type: 'number',
						title: 'Angular Speed',
						minimum: 0,
						maximum: 3600,
						default: 90
					},
					{
						key: 'angularSpeedDev',
						type: 'number',
						title: 'Angular Speed Dev',
						minimum: 0,
						maximum: 360,
						default: 0
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_Tracker.ts',
				i18nKey: 'triggerTracker'
			},
			{
				id: 'e6bc00a65d2cb60d',
				title: 'Trigger - Random Parameters',
				role: 'scene',
				parameters: [
					{
						key: 'speedDev',
						type: 'number',
						title: 'Speed Deviation',
						minimum: 0,
						maximum: 100,
						default: 0
					},
					{
						key: 'angleDev',
						type: 'number',
						title: 'Angle Deviation',
						minimum: 0,
						maximum: 360,
						default: 0
					},
					{
						key: 'durationDev',
						type: 'number',
						title: 'Duration Deviation',
						minimum: 0,
						maximum: 36000,
						default: 0
					}
				],
				script: 'Assets/Extensions/scene-object-scripts/Trigger_RandomParameters.ts',
				i18nKey: 'triggerRandomParameters'
			}
		]
	}
} satisfies PluginManifest;
