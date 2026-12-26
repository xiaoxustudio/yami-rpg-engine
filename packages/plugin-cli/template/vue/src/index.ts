import { definePlugin } from '@open-yami/plugin-sdk';

export default definePlugin({
	activate(ctx) {
		ctx.commands.register({
			id: '__PLUGIN_ID__.hello',
			title: '__PLUGIN_NAME__: Say Hello',
			run: () => {
				const settings = ctx.settings.get<{ greeting?: string }>('__PLUGIN_ID__');
				return `${settings.greeting?.trim() || 'Hello'} from __PLUGIN_NAME__`;
			}
		});
		ctx.views.register({
			id: '__PLUGIN_ID__.panel',
			title: 'Hello Panel',
			component: () => import('./HelloPanel.vue')
		});
	},
	deactivate() {}
});
