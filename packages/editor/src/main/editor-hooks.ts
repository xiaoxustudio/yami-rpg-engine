import { Window } from '@app/tools/window-object.ts';
import { getLazyWindow } from '@app/tools/window-registry';
import { Log } from '@app/log/log-window.ts';
import { setEditorProjectHooks } from '@app/services/project/editor.ts';

const Title = getLazyWindow('title', () =>
	import('@app/tools/window-cluster').then((m) => m.Title)
);

setEditorProjectHooks({
	onWindowSaveDispatch: () => Window.closeAll!(),
	onWindowConfirm: (options, items) => Window.confirm!(options, items),
	onTitleChanged: () => Title.updateTitleName!(),
	onPluginLoad: () => {
		void import('@app/plugins/menu-bridge')
			.then((module) => module.startPluginMenuBridge())
			.catch((error: unknown) => console.warn('[yami] plugin menu bridge failed:', error));
		void import('@app/plugins/editor-plugin-host')
			.then(async (module) => {
				await module.notifyProjectOpened();
				const customCommands = await import('@app/commands/command-custom.ts');
				await customCommands.bindCustomCommandRegistry();
			})
			.catch((error: unknown) => console.warn('[yami] project opened event failed:', error));
	},
	onError: (error) => Log.throw!(error)
});
