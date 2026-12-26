import { definePlugin } from '@open-yami/plugin-sdk';

export default definePlugin({
	activate(ctx) {
		ctx.commands.register({
			id: '__PLUGIN_ID__.hello',
			title: '__PLUGIN_NAME__: Say Hello',
			run: () => 'Hello from __PLUGIN_NAME__'
		});
	},
	deactivate() {}
});
