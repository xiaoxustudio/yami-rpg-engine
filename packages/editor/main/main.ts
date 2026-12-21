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

const PLUGIN_SCHEME = 'yami-plugin';
const PLUGIN_MIME: Record<string, string> = {
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf'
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
	}
]);

function pluginProtocolResponse(pluginsRoot: string, requestUrl: string): Response {
	try {
		const url = new URL(requestUrl);
		const pluginId = decodeURIComponent(url.hostname);
		const segments = url.pathname
			.split('/')
			.filter(Boolean)
			.map((segment) => decodeURIComponent(segment));
		if (!pluginId || pluginId === '.' || pluginId === '..' || segments.length < 2) {
			return new Response('not found', { status: 404 });
		}
		const version = segments[0];
		const relative = segments.slice(1);
		if (
			version === '.' ||
			version === '..' ||
			relative.some((part) => part === '.' || part === '..' || part.includes('\\'))
		) {
			return new Response('forbidden', { status: 403 });
		}
		const pluginRoot = path.resolve(pluginsRoot, pluginId, version);
		const target = path.resolve(pluginRoot, ...relative);
		if (!target.startsWith(pluginRoot + path.sep)) {
			return new Response('forbidden', { status: 403 });
		}
		const realRoot = fs.realpathSync(pluginRoot);
		const realTarget = fs.realpathSync(target);
		if (!realTarget.startsWith(realRoot + path.sep) || !fs.statSync(realTarget).isFile()) {
			return new Response('not found', { status: 404 });
		}
		const body = fs.readFileSync(realTarget);
		const contentType =
			PLUGIN_MIME[path.extname(realTarget).toLowerCase()] ?? 'application/octet-stream';
		return new Response(body, {
			status: 200,
			headers: {
				'content-type': contentType,
				'access-control-allow-origin': '*',
				'cache-control': 'no-store'
			}
		});
	} catch {
		return new Response('not found', { status: 404 });
	}
}

function registerPluginProtocol(): void {
	const pluginsRoot = path.resolve(os.homedir(), '.openyami', 'plugins');
	protocol.handle(PLUGIN_SCHEME, (request) => pluginProtocolResponse(pluginsRoot, request.url));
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
			const allowed = url.startsWith('file://') || url.startsWith(VITE_DEV_URL);
			if (!allowed) event.preventDefault();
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
