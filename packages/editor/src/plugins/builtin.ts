import { definePlugin, type PluginManifest } from '@yami/plugin-sdk';
import type { PluginSource } from '@yami/plugin-host';
import { builtinBridge } from './builtin-bridge';

const manifest: PluginManifest = {
	manifestVersion: 1,
	id: 'yami.builtin.welcome',
	version: '1.0.0',
	displayName: 'Yami Built-in',
	description: '内置示例扩展：演示视图、命令、权限与设置驱动的扩展链路。',
	author: 'Yami',
	engines: { editor: '^1.0.0', pluginApi: '^1.0.0' },
	permissions: ['project:read'],
	activationEvents: ['onView:yami.builtin.welcome', 'onCommand:yami.builtin.about'],
	contributes: {
		views: [
			{
				id: 'yami.builtin.welcome',
				title: '开始使用',
				location: 'panel',
				description: '内置扩展示例'
			}
		],
		commands: [
			{
				id: 'yami.builtin.about',
				title: '查看扩展宿主信息',
				category: '扩展',
				description: '返回扩展宿主版本并弹出通知',
				keybindings: ['Mod+Alt+H']
			}
		],
		settings: [
			{
				id: 'yami.builtin.welcome',
				title: '内置扩展示例',
				description: '用于验证设置 schema 驱动表单与持久化',
				scope: 'profile',
				schema: {
					type: 'object',
					properties: {
						showVersion: {
							type: 'boolean',
							title: '显示插件 API 版本',
							description: '在命令输出中附带 pluginApi 版本号',
							default: true
						}
					}
				}
			}
		],
		menus: [
			{
				id: 'yami.builtin.menu.about',
				slot: 'window',
				command: 'yami.builtin.about',
				title: 'Extension Host Info'
			}
		]
	}
};

const definition = definePlugin({
	activate(ctx) {
		builtinBridge.info = ctx.core.info;
		ctx.views.register({
			id: 'yami.builtin.welcome',
			component: () => import('../components/plugins/BuiltinWelcome.vue')
		});
		ctx.commands.register({
			id: 'yami.builtin.about',
			run: () => {
				const summary = ctx.core.project.summary();
				const settings = ctx.settings.get<{ showVersion?: boolean }>(
					'yami.builtin.welcome'
				);
				const result = {
					pluginApi: ctx.core.info.pluginApi,
					showVersion: settings.showVersion ?? true,
					project: summary
				};
				ctx.ui.notify(
					summary?.open
						? `${summary.name} · Plugin API ${ctx.core.info.pluginApi}`
						: `Plugin API ${ctx.core.info.pluginApi}`,
					'info'
				);
				return result;
			}
		});
		builtinBridge.runDemoCommand = () => ctx.commands.execute('yami.builtin.about');
	},
	deactivate() {
		builtinBridge.info = null;
		builtinBridge.runDemoCommand = null;
	}
});

export const builtinPluginSources: PluginSource[] = [
	{
		manifest,
		builtin: true,
		source: 'builtin:yami.builtin.welcome',
		load: () => ({ default: definition })
	}
];
