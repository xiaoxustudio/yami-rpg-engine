import { app, Menu, protocol, session } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createEditorWindow } from './window-manager.ts';
import { promises } from './ipc-handlers.ts';
import { registerAiHandlers } from './ai/chat.ts';
import { logBoot, setDebugMode } from './log.ts';
import { initAutoUpdater } from './updater.ts';
import { pluginProtocolResponse } from './services/plugin-protocol.ts';
import { appAssetProtocolResponse } from './services/app-protocol.ts';

const PLUGIN_SCHEME = 'yami-plugin';
const APP_SCHEME = 'yami-app';
const SHARED_MODULE_FILES: Record<string, string> = {
	vue: 'vue',
	pinia: 'pinia',
	'vue-i18n': 'vue-i18n',
	'plugin-sdk': 'plugin-sdk',
	'plugin-sdk-vue': 'plugin-sdk-vue',
	'plugin-host': 'plugin-host',
	'ui-kit': 'ui-kit'
};

protocol.registerSchemesAsPrivileged([
	{
		scheme: PLUGIN_SCHEME,
		privileges: {
			standard: true,
			secure: true,
			supportFetchAPI: true,
			corsEnabled: true,
			stream: true
		}
	},
	{
		scheme: APP_SCHEME,
		privileges: {
			standard: true,
			secure: true,
			supportFetchAPI: true,
			corsEnabled: true,
			stream: true
		}
	}
]);

function sharedModuleUrl(name: string): string | undefined {
	const file = SHARED_MODULE_FILES[name];
	if (!file) return undefined;
	return useViteDev
		? `${VITE_DEV_URL}/src/plugins/shared/${file}.ts`
		: `${APP_SCHEME}://app/assets/shared/${file}.js`;
}

function registerPluginProtocol(): void {
	const pluginsRoot = path.resolve(os.homedir(), '.openyami', 'plugins');
	const distRoot = path.resolve(dirname, 'dist');
	const allowedOrigins = new Set(['null', new URL(VITE_DEV_URL).origin]);
	const allowedOrigin = (request: {
		headers: { get(name: string): string | null };
	}): string | null => {
		const origin = request.headers.get('origin');
		return origin && allowedOrigins.has(origin) ? origin : null;
	};
	protocol.handle(PLUGIN_SCHEME, (request) =>
		pluginProtocolResponse(pluginsRoot, request.url, allowedOrigin(request), sharedModuleUrl)
	);
	protocol.handle(APP_SCHEME, (request) =>
		appAssetProtocolResponse(distRoot, request.url, allowedOrigin(request))
	);
}

let debug = false;
let dirname = app.getAppPath();
const regexp = /^--dirname=(.+)$/;
let match;
for (const arg of process.argv) {
	if ((match = arg.match(regexp))) {
		dirname = path.resolve(dirname, match[1]);
		debug = true;
		break;
	}
}

const devServerUrl = process.argv.find((arg) => arg.startsWith('--dev-server-url='))?.split('=')[1];
const VITE_DEV_URL = devServerUrl || 'http://localhost:5173';
const useViteDev = !!devServerUrl;
setDebugMode(debug);

logBoot('main-modules-loaded');

const extensionPath = path.resolve(dirname, 'extension');

/**
 * 加载 extension/ 下的全部扩展。
 */
async function loadExtensions(root: string): Promise<void> {
	if (!fs.existsSync(root)) {
		fs.mkdirSync(root, { recursive: true });
		return;
	}
	for (const entry of fs.readdirSync(root)) {
		const full = path.resolve(root, entry);
		try {
			// oxlint-disable-next-line no-await-in-loop
			await session.defaultSession.loadExtension(full);
		} catch (error) {
			console.error(`[extension] 加载失败 ${entry}: ${(error as Error).message}`);
		}
	}
}

app.on('ready', () => {
	logBoot('app-ready');
	session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
		callback(false);
	});
	session.defaultSession.setPermissionCheckHandler(() => false);

	app.on('web-contents-created', (_event, contents) => {
		contents.setWindowOpenHandler(() => ({ action: 'deny' }));
		contents.on('will-navigate', (event, url) => {
			let origin = '';
			try {
				origin = new URL(url).origin;
			} catch {
				origin = '';
			}
			if (origin !== new URL(VITE_DEV_URL).origin) event.preventDefault();
		});
	});

	registerPluginProtocol();
	createEditorMenu();
	registerAiHandlers();
	createEditorWindow(debug, dirname, useViteDev, VITE_DEV_URL);
	logBoot('window-created');
	initAutoUpdater();
	void loadExtensions(extensionPath).catch((error: unknown) => {
		console.error(`[extension] 扫描扩展目录失败: ${(error as Error).message}`);
	});
});

app.on('window-all-closed', () => {
	app.quit();
});

app.on('before-quit', async (event) => {
	event.preventDefault();
	await Promise.allSettled(promises);
	app.exit();
});

const createEditorMenu = function () {
	const template = createMenuTemplate();

	const menu = Menu.buildFromTemplate(template);
	Menu.setApplicationMenu(menu);
};

const createMenuTemplate = function () {
	const template = [];
	const file = {
		label: 'File',
		submenu: [] as MenuItemConstructorOptions[]
	};
	const edit = {
		label: 'Edit',
		submenu: [] as MenuItemConstructorOptions[]
	};
	if (debug) {
		file.submenu.push({
			label: 'Reload',
			accelerator: 'F5',
			role: 'forceReload'
		});
	}
	if (process.platform !== 'darwin') {
		file.submenu.push({
			label: 'FullScreen',
			accelerator: 'F11',
			role: 'toggleFullScreen' as 'togglefullscreen'
		});
	}
	file.submenu.push({
		label: 'Toogle DevTools',
		accelerator: 'F12',
		role: 'toggleDevTools'
	});
	if (process.platform === 'darwin' && debug) {
		edit.submenu.push(
			{ role: 'undo' },
			{ role: 'redo' },
			{ type: 'separator' },
			{ role: 'cut' },
			{ role: 'copy' },
			{ role: 'paste' },
			{ role: 'selectAll' }
		);
	}
	if (file.submenu.length !== 0) {
		template.push(file);
	}
	if (edit.submenu.length !== 0) {
		template.push(edit);
	}
	return template;
};
