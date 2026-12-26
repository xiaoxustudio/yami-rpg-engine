import { definePlugin } from '@open-yami/plugin-sdk';
import { basicState, resetBasicState } from './state';

const COMMAND_ID = 'example.basic.hello';

export default definePlugin({
	activate(ctx) {
		basicState.greet = () => ctx.commands.execute(COMMAND_ID);
		ctx.views.register({
			id: 'example.basic.panel',
			component: () => import('./BasicPanel.vue')
		});
		ctx.commands.register({
			id: COMMAND_ID,
			run: () => {
				const message = 'Hello from Basic Extension';
				basicState.message = message;
				ctx.ui.notify(message, 'success');
				return { message };
			}
		});
	},
	deactivate() {
		resetBasicState();
	}
});
