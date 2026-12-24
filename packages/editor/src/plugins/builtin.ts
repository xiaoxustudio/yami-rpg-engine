import { definePlugin, type PluginManifest } from '@yami/plugin-sdk';
import type { PluginSource } from '@yami/plugin-host';
import { builtinBridge } from './builtin-bridge';

const manifest: PluginManifest = {
	manifestVersion: 2,
	id: 'yami.builtin.welcome',
	kind: 'editor',
	version: '1.0.0',
	displayName: 'Yami Built-in',
	description: '内置示例扩展：演示视图、命令、权限与设置驱动的扩展链路。',
	author: 'Yami',
	engines: { editor: '^1.0.0', pluginApi: '^2.0.0' },
	permissions: ['project:read'],
	activationEvents: [
		'onView:yami.builtin.welcome',
		'onCommand:yami.builtin.about',
		'onInspector:fileActor'
	],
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
						},
						accent: {
							type: 'custom',
							fieldType: 'yami.builtin.accent',
							title: 'Accent',
							description: '演示 inspector.fields 字段渲染器',
							default: 'amber'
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
		],
		icons: [{ id: 'yami.builtin.icon.about', title: 'Extension host', glyph: 'ℹ' }],
		themes: [
			{
				id: 'yami.builtin.amber',
				title: 'Amber',
				kind: 'dark',
				tokens: {
					'--ym-color-primary': '#c97b2e',
					'--ym-color-primary-hover': '#e08c3a',
					'--ym-color-selected': '#c97b2e'
				}
			}
		]
	}
};

const definition = definePlugin({
	activate(ctx) {
		ctx.i18n.addMessages('zh-CN', {
			status: '扩展宿主就绪',
			statusTooltip: '运行扩展宿主信息命令',
			inspectorSectionTitle: '扩展宿主'
		});
		ctx.i18n.addMessages('en-US', {
			status: 'Extension host ready',
			statusTooltip: 'Run the extension host info command',
			inspectorSectionTitle: 'Extension Host'
		});
		builtinBridge.info = ctx.core.info;
		ctx.views.register({
			id: 'yami.builtin.welcome',
			component: () => import('../components/plugins/BuiltinWelcome.vue')
		});
		ctx.inspector.fields.register({
			type: 'yami.builtin.accent',
			title: 'Accent Field',
			component: () => import('../components/plugins/BuiltinAccentField.vue')
		});
		ctx.inspector.sections.register({
			id: 'yami.builtin.inspector',
			target: 'fileActor',
			title: ctx.i18n.t('inspectorSectionTitle'),
			component: () => import('../components/plugins/BuiltinInspectorSection.vue')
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
		ctx.statusBar.contribute({
			id: 'yami.builtin.status',
			position: 'right',
			icon: 'yami.builtin.icon.about',
			text: ctx.i18n.t('status'),
			tooltip: ctx.i18n.t('statusTooltip'),
			command: 'yami.builtin.about',
			order: 10
		});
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
