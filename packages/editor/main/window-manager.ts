import { app, BrowserWindow } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent, BrowserWindowExtension } from './types/main.ts';
import { CHANNELS } from '../src/services/ipc/channels.ts';
import * as apkProcessor from './apk.ts';
import { registerPlayerWindow, setEditorWindow } from './window-registry.ts';
import { isDebugMode, logBoot } from './log.ts';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { promises as FSP } from 'fs';

export const createEditorWindow = function (
	debug: boolean,
	dirname: string,
	useViteDev: boolean,
	viteDevUrl: string
) {
	const editor = new BrowserWindow({
		title: 'Yami RPG Editor',
		width: 1600,
		height: 900,
		useContentSize: true,
		backgroundColor: '#181818',
		frame: process.platform === 'darwin',
		show: false,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			preload: path.resolve(app.getAppPath(), 'dist-electron', 'preload.js'),
			spellcheck: false,
			additionalArguments: debug ? ['--debug-mode'] : []
		}
	}) as BrowserWindow & BrowserWindowExtension;

	editor.setMenuBarVisibility(process.platform === 'darwin');

	editor.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	editor.webContents.on('will-navigate', (event) => {
		event.preventDefault();
	});

	editor.webContents.on('console-message', (details) => {
		const { level, message, lineNumber, sourceId } = details;
		const text = `[renderer:${level}] ${message} (${sourceId}:${lineNumber})`;
		if (level === 'error') {
			console.error(text);
		} else if (isDebugMode()) {
			console.log(text);
		}
	});

	if (useViteDev) {
		void editor.loadURL(viteDevUrl);
	} else {
		const indexPath = path.resolve(dirname, 'dist/index.html');
		void editor.loadFile(indexPath);
	}
	logBoot('load-started');
	editor.webContents.once('did-finish-load', () => logBoot('did-finish-load'));

	editor.on('maximize', () => editor.send(CHANNELS.send.maximize));
	editor.on('unmaximize', () => editor.send(CHANNELS.send.unmaximize));
	editor.on('enter-full-screen', () => editor.send(CHANNELS.send.enterFullScreen));
	editor.on('leave-full-screen', () => editor.send(CHANNELS.send.leaveFullScreen));

	const configPath = path.resolve(path.join(os.homedir(), '.openyami'), 'config.json');
	const promise = FSP.readFile(configPath);
	editor.once('ready-to-show', () => {
		logBoot('ready-to-show');
		editor.show();
		editor.maximize();
		promise
			.then((config: Buffer) => {
				editor.webContents.setZoomFactor(JSON.parse(config.toString()).zoom);
			})
			.catch(() => {
				editor.webContents.setZoomFactor(1);
			});
	});

	let forceCloseId: NodeJS.Timeout | null = null;

	// 计划强制关闭应用
	function scheduleForceClose() {
		forceCloseId = setTimeout(() => {
			if (!editor.stopCloseEvent) {
				editor.stopCloseEvent = true;
				editor.close();
			}
		}, 2000);
	}

	// 取消强制关闭应用
	function cancelForceClose() {
		if (forceCloseId !== null) {
			clearTimeout(forceCloseId);
			forceCloseId = null;
		}
	}
	editor.cancelForceClose = cancelForceClose;

	editor.on('close', (event) => {
		if (!editor.stopCloseEvent) {
			apkProcessor.abortBuild();
			editor.send(CHANNELS.send.beforeCloseWindow);
			event.preventDefault();
			scheduleForceClose();
		}
	});

	setEditorWindow(editor);
	editor.on('closed', () => setEditorWindow(null));
};

export const resolvePlayerProjectDir = function (value: unknown): string | null {
	if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) return null;
	try {
		const realRoot = fs.realpathSync(path.resolve(value));
		if (!fs.statSync(realRoot).isDirectory()) return null;
		for (const relative of ['index.html', path.join('Data', 'config.json')]) {
			const target = fs.realpathSync(path.join(realRoot, relative));
			const inside = path.relative(realRoot, target);
			if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return null;
			if (!fs.statSync(target).isFile()) return null;
		}
		return realRoot;
	} catch {
		return null;
	}
};

export const createPlayerWindow = function (
	parent: BrowserWindow & BrowserWindowExtension,
	projectDir: string
): (BrowserWindow & BrowserWindowExtension) | null {
	const projectRoot = resolvePlayerProjectDir(projectDir);
	if (!projectRoot) return null;
	const config = path.resolve(projectRoot, 'Data/config.json');
	let parsed: { window?: unknown };
	try {
		parsed = JSON.parse(fs.readFileSync(config).toString()) as { window?: unknown };
	} catch {
		return null;
	}
	const window = parsed.window as
		| {
				title?: unknown;
				width?: unknown;
				height?: unknown;
				display?: unknown;
		  }
		| undefined;
	if (
		!window ||
		typeof window.title !== 'string' ||
		typeof window.width !== 'number' ||
		typeof window.height !== 'number'
	) {
		return null;
	}

	let windowHeight = window.height;
	if (process.platform === 'win32') {
		windowHeight = Math.max(windowHeight - 20, 0);
	}

	const iconPath = path.join(projectRoot, 'Icon', 'icon.png');
	const allowedRoots = [projectRoot];
	for (const name of ['documents', 'appData', 'desktop'] as const) {
		try {
			allowedRoots.push(app.getPath(name));
		} catch (error) {
			void error;
		}
	}
	const player = new BrowserWindow({
		...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
		title: window.title,
		width: window.width,
		height: windowHeight,
		useContentSize: true,
		backgroundColor: 'black',
		show: false,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			preload: path.resolve(app.getAppPath(), 'dist-electron', 'preload-player.js'),
			spellcheck: false,
			additionalArguments: [
				...(isDebugMode() ? ['--debug-mode'] : []),
				`--yami-project=${projectRoot}`,
				`--yami-allowed-roots=${JSON.stringify(allowedRoots)}`
			]
		}
	}) as BrowserWindow & BrowserWindowExtension;
	player.config = window;

	player.setMenuBarVisibility(false);

	player.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	player.webContents.on('will-navigate', (event) => {
		event.preventDefault();
	});

	void player.loadFile(path.join(projectRoot, 'index.html'));

	player.once('ready-to-show', () => {
		player.show();
		switch (window.display) {
			case 'windowed':
				break;
			case 'maximized':
				player.maximize();
				break;
			case 'fullscreen':
				player.setFullScreen(true);
				break;
		}
	});

	player.on('close', (event) => {
		if (!player.stopCloseEvent) {
			player.send(CHANNELS.send.beforeCloseWindow);
			event.preventDefault();
			setTimeout(() => {
				if (!player.stopCloseEvent) {
					player.stopCloseEvent = true;
					player.close();
				}
			}, 2000);
		}
	});

	player.once('closed', () => {
		if (parent && !parent?.isDestroyed()) {
			parent.send(CHANNELS.send.playerWindowClosed);
		}
	});
	registerPlayerWindow(player);
	return player;
};

// 获取事件来源窗口
export const getWindowFromEvent = function (
	event: IpcMainEvent | IpcMainInvokeEvent
): BrowserWindow & BrowserWindowExtension {
	return BrowserWindow.fromWebContents(event.sender) as BrowserWindow & BrowserWindowExtension;
};
