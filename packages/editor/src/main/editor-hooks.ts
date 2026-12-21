import { Window } from '@app/tools/window-object.ts';
import { getLazyWindow } from '@app/tools/window-registry';
import { Log } from '@app/log/log-window.ts';
import { PluginManager } from '@app/plugin/plugin.ts';
import { setEditorProjectHooks } from '@app/services/project/editor.ts';

const Title = getLazyWindow('title', () =>
	import('@app/tools/window-cluster').then((m) => m.Title)
);

setEditorProjectHooks({
	onWindowSaveDispatch: () => Window.closeAll!(),
	onWindowConfirm: (options, items) => Window.confirm!(options, items),
	onTitleChanged: () => Title.updateTitleName!(),
	onPluginLoad: (project) => {
		PluginManager.loadFromProject!(project);
		void import('@app/plugins/menu-bridge')
			.then((module) => module.startPluginMenuBridge())
			.catch((error: unknown) => console.warn('[yami] plugin menu bridge failed:', error));
		void import('@app/plugins/editor-plugin-host')
			.then((module) => module.notifyProjectOpened())
			.catch((error: unknown) => console.warn('[yami] project opened event failed:', error));
	},
	onError: (error) => Log.throw!(error)
});
