import { definePlugin } from '@yami/plugin-sdk';
import { demoState, resetDemoState, type DemoSettings } from './state';

export default definePlugin({
	activate(ctx) {
		ctx.i18n.addMessages('zh-CN', {
			greet: '打个招呼',
			refresh: '刷新',
			noProject: '当前没有打开项目',
			loading: '正在激活插件…',
			statusTooltip: '运行 Demo 问候命令'
		});
		ctx.i18n.addMessages('en-US', {
			greet: 'Greet',
			refresh: 'Refresh',
			noProject: 'No project open',
			loading: 'Activating plugin…',
			statusTooltip: 'Run demo greet command'
		});

		const readSettings = (): DemoSettings => ctx.settings.get<DemoSettings>('demo.hello');
		const buildMessage = (): string => {
			const settings = readSettings();
			const greeting = settings.greeting?.trim() || 'Hello';
			const suffix = `${settings.loud ? '!' : ''}${settings.style === 'fancy' ? ' ✦' : ''}`;
			const repeat = Math.min(Math.max(settings.repeat ?? 1, 1), 5);
			return Array.from({ length: repeat }, () => `${greeting}${suffix}`).join(' ');
		};
		function contributeStatus(): void {
			ctx.statusBar.contribute({
				id: 'demo.hello.status',
				position: 'left',
				icon: 'demo.hello.icon',
				text: demoState.message,
				tooltip: ctx.i18n.t('statusTooltip'),
				command: 'demo.hello.greet',
				order: 5
			});
		}
		const sync = (): void => {
			demoState.info = ctx.core.info;
			demoState.summary = ctx.core.project.summary();
			demoState.settings = { ...readSettings() };
			demoState.message = buildMessage();
			contributeStatus();
		};

		demoState.labels = {
			greet: ctx.i18n.t('greet'),
			refresh: ctx.i18n.t('refresh'),
			noProject: ctx.i18n.t('noProject'),
			loading: ctx.i18n.t('loading')
		};
		demoState.refresh = sync;
		demoState.greet = () => ctx.commands.execute('demo.hello.greet');

		ctx.views.register({
			id: 'demo.hello.panel',
			component: () => import('./HelloPanel.vue')
		});
		ctx.inspector.fields.register({
			type: 'demo-tone',
			component: () => import('./ToneField.vue')
		});
		ctx.inspector.sections.register({
			id: 'demo.hello.inspector',
			target: 'fileActor',
			title: 'Demo',
			component: () => import('./InspectorSection.vue')
		});
		ctx.commands.register({
			id: 'demo.hello.greet',
			run: () => {
				sync();
				const message = demoState.message;
				ctx.ui.notify(message, 'success');
				return {
					message,
					project: demoState.summary,
					settings: { ...readSettings() }
				};
			}
		});
		ctx.register('runtime.commands', {
			id: 'demo.hello.runtime-info',
			title: 'Demo Runtime Info',
			run: () => {
				sync();
				return {
					message: demoState.message,
					source: 'runtime'
				};
			}
		});
		ctx.on('settings:changed', () => {
			sync();
		});
		ctx.on('project:opened', () => {
			sync();
		});
		ctx.on('project:closed', () => {
			sync();
		});
		sync();
	},
	deactivate() {
		resetDemoState();
	}
});
