import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { getAudioStore } from '@app/stores/audio.ts';
import { getSelectorInstance } from '@app/stores/selector.ts';
import { getBrowserInstance } from '@app/stores/browser.ts';
import { getInspectorStore } from '@app/stores/inspector.ts';
import { getProjectStore } from '@app/stores/project.ts';
import { getUIStore } from '@app/stores/ui.ts';
import { Data } from '@app/data/data-object.ts';
import { getDirectoryTree } from '@app/services/file-system/directory-tree.ts';
import { getLazyWindow } from '@app/tools/window-registry';
import { Editor } from './editor.ts';
import { WebServer } from '@app/services/ipc/webserver.ts';
import { GL } from '@app/engine/webgl/webgl-init.ts';
import { resetResourceIndex } from '@app/services/ai/resource-index/index.ts';

const loadCluster = () => import('@app/tools/window-cluster');
const Layout = getLazyWindow('layout', () => loadCluster().then((m) => m.Layout));
const Printer = getLazyWindow('printer', () => loadCluster().then((m) => m.Printer));
const Scene = getLazyWindow('scene', () => loadCluster().then((m) => m.Scene));

function close(this: typeof Editor, save = true) {
	Layout.manager.switch(null);
	if (this.state === 'open') {
		this.state = 'closed';
		if (save) {
			this.saveProject!();
			this.saveManifest!();
		}
		this.switchHotkey!(false);
		this.config!.project = '';
		this.project = null;
		Editor.hooks.onWindowSaveDispatch();
		Scene.close!();
		getUIStore().close();
		getDirectoryTree()?.close();
		getInspectorStore().close();
		getBrowserInstance()?.close?.();
		getSelectorInstance()?.close?.();
		Data.close!();
		getAudioStore().close();
		Printer.clearFonts();
		getProjectStore().stopTSC();
		Editor.hooks.onTitleChanged();
		GL.textureManager.clear();
		WebServer.stop();
		resetResourceIndex();
		void import('@app/plugins/editor-plugin-host')
			.then((module) => module.notifyProjectClosed())
			.catch(() => undefined);
	}
}

function quit(this: typeof Editor) {
	this.saveConfig!();
	this.saveProject!();
	this.saveManifest!();
	WebServer.stop();
	YamiIpc.send.forceCloseWindow();
}

export function initProjectClose(): void {
	Editor.close = close;
	Editor.quit = quit;
}
