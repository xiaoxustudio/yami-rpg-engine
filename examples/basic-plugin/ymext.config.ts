import type { PluginManifest } from '@open-yami/plugin-sdk';

export default {
	manifestVersion: 2,
	id: 'example.basic',
	kind: 'editor',
	displayName: 'Example: Basic Extension',
	description: '基础扩展插件示例：新增一个面板与一条命令。',
	author: 'Yami',
	version: '1.0.0',
	engines: {
		editor: '^1.0.0',
		core: '^1.0.0',
		pluginApi: '^2.0.0'
	},
	permissions: ['project:read'],
	activationEvents: ['onView:example.basic.panel', 'onCommand:example.basic.hello'],
	devEntry: './src/index.ts',
	entries: {
		editor: './dist/editor.js'
	},
	contributes: {
		commands: [
			{
				id: 'example.basic.hello',
				title: 'Example: Say Hello',
				description: '弹出一条问候通知'
			}
		],
		views: [
			{
				id: 'example.basic.panel',
				title: 'Basic Panel',
				location: 'panel',
				description: '由基础示例插件贡献的面板'
			}
		]
	}
} satisfies PluginManifest;
