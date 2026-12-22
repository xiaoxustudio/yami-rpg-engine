import { app, ipcMain, dialog, shell, clipboard, BrowserWindow, net } from 'electron';
import {
	discoverInstalledPluginSources,
	installPluginPackage,
	listInstalledPlugins,
	parseTrustedKeys,
	uninstallPlugin
} from './services/plugin-installer.ts';
import type { PluginInstallRequest } from '../src/services/ipc/channels.ts';
import type { BrowserWindowExtension } from './types/main.ts';
import { CHANNELS } from '../src/services/ipc/channels.ts';
import { promises as FSP, createWriteStream } from 'fs';
import path from 'path';
import { getServerState, startServer, toQrcode, getLocalIp } from './services/server.ts';
import { toExcel, fromExcel } from './services/excel.ts';
import { startTSC, stopTSC, compileTscFile } from './services/tsc.ts';
import { getWindowFromEvent, createPlayerWindow } from './window-manager.ts';
import * as apkProcessor from './apk.ts';
import uglifyJs from 'uglify-js';

/**
 * `on` 通道路径入参的统一体检：非空字符串、不含 NUL、且**归一化后是绝对路径**。
 *
 * 合法返回规范化后的绝对路径，不合法返回 `null` 由调用方静默忽略。
 */
function resolveIpcPath(value: unknown): string | null {
	if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) return null;
	const normalized = path.normalize(value);
	return path.isAbsolute(normalized) ? normalized : null;
}

const writeFile = async (filePath: string, text: string | Uint8Array, check?: boolean) => {
	if (typeof filePath !== 'string' || filePath.length === 0 || filePath.includes('\0')) {
		throw new Error('invalid file path');
	}
	if (!path.isAbsolute(path.normalize(filePath))) {
		throw new Error('file path must be absolute');
	}
	if (check) await FSP.stat(filePath);
	return FSP.writeFile(filePath, text);
};

export const promises: Promise<unknown>[] = [];
const protectPromise = function (promise: Promise<unknown>) {
	promises.push(promise);
	void promise.finally(() => {
		const index = promises.indexOf(promise);
		if (index !== -1) {
			void promises.splice(index, 1);
		}
	});
	return promise;
};

ipcMain.on(CHANNELS.on.getServerState, (event) => {
	event.returnValue = getServerState();
});

ipcMain.handle(CHANNELS.invoke.startServer, (event, config) => {
	return startServer(event, config);
});

ipcMain.handle(CHANNELS.invoke.toQrcode, (_event, url) => {
	return toQrcode(url);
});

ipcMain.handle(CHANNELS.invoke.getLocalIp, () => {
	return getLocalIp();
});

ipcMain.handle(CHANNELS.invoke.toExcel, (event, body) => {
	return toExcel(event, body);
});

ipcMain.handle(CHANNELS.invoke.fromExcel, (event) => {
	return fromExcel(event);
});

ipcMain.on(CHANNELS.on.getDirPathSync, (event, location) => {
	switch (location) {
		case 'app-data':
			event.returnValue = app.getPath('appData');
			break;
		case 'documents':
			event.returnValue = app.getPath('documents');
			break;
		case 'desktop':
			event.returnValue = app.getPath('desktop');
			break;
		case 'local':
			event.returnValue = app.getAppPath();
			break;
	}
});

ipcMain.handle(CHANNELS.invoke.getDirPath, (_event, location) => {
	switch (location) {
		case 'app-data':
			return app.getPath('appData');
		case 'documents':
			return app.getPath('documents');
		case 'desktop':
			return app.getPath('desktop');
		case 'local':
			return app.getAppPath();
	}
});

ipcMain.handle(CHANNELS.invoke.writeFile, (_event, filePath, text, check) => {
	return protectPromise(writeFile(filePath, text, check));
});

ipcMain.handle(CHANNELS.invoke.waitWriteFile, () => {
	return Promise.allSettled(promises);
});

ipcMain.on(CHANNELS.on.clipboardHas, (event, format: string) => {
	const buffer = clipboard.readBuffer(format);
	event.returnValue = buffer.length !== 0;
});
ipcMain.on(CHANNELS.on.clipboardRead, (event, format: string) => {
	const buffer = clipboard.readBuffer(format);
	const string = buffer.toString();
	try {
		event.returnValue = string ? JSON.parse(string) : null;
	} catch {
		event.returnValue = null;
	}
});
ipcMain.on(CHANNELS.on.clipboardReadText, (event) => {
	event.returnValue = clipboard.readText();
});
ipcMain.on(CHANNELS.on.clipboardWriteText, (event, text: string) => {
	clipboard.writeText(text);
	event.returnValue = undefined;
});
ipcMain.on(CHANNELS.on.clipboardWrite, (event, format: string, object: unknown) => {
	const string = JSON.stringify(object);
	const buffer = Buffer.from(string);
	clipboard.writeBuffer(format, buffer);
	event.returnValue = undefined;
});

ipcMain.on(CHANNELS.on.minimizeWindow, (event) => {
	const window = getWindowFromEvent(event);
	if (window.isMinimized()) {
		window.restore();
	} else {
		window.minimize();
	}
});

ipcMain.on(CHANNELS.on.maximizeWindow, (event) => {
	const window = getWindowFromEvent(event);
	if (!window.isFullScreen()) {
		if (window.isMaximized()) {
			window.unmaximize();
		} else {
			window.maximize();
		}
	}
});

ipcMain.on(CHANNELS.on.closeWindow, (event) => {
	const window = getWindowFromEvent(event);
	window.close();
});

ipcMain.on(CHANNELS.on.preventCloseWindow, (event) => {
	const window = getWindowFromEvent(event);
	window.cancelForceClose?.();
});

ipcMain.on(CHANNELS.on.forceCloseWindow, (event) => {
	const window = getWindowFromEvent(event);
	window.stopCloseEvent = true;
	window.close();
});

ipcMain.on(CHANNELS.on.toggleFullScreen, (event) => {
	const window = getWindowFromEvent(event);
	window.setFullScreen(!window.isFullScreen());
});

ipcMain.on(CHANNELS.on.openPath, (_event, targetPath) => {
	const safePath = resolveIpcPath(targetPath);
	if (safePath === null) return;
	void shell.openPath(safePath);
});

ipcMain.on(CHANNELS.on.openVscode, (_event, scriptPath, line, column) => {
	const normalized = resolveIpcPath(scriptPath);
	if (normalized === null) return;
	const url = `${normalized}:${Number(line) || 0}:${Number(column) || 0}`.replace(/[?#]/g, '');
	void shell.openExternal(`vscode://file/${url}`);
});

ipcMain.on(CHANNELS.on.showItemInFolder, (_event, filePath) => {
	const safePath = resolveIpcPath(filePath);
	if (safePath === null) return;
	shell.showItemInFolder(safePath);
});

let currentprojectPath = '';
let currentPlayerWindow: (BrowserWindow & BrowserWindowExtension) | null = null;
ipcMain.on(CHANNELS.on.createPlayerWindow, (event, projectPath) => {
	const window = getWindowFromEvent(event);
	currentprojectPath = projectPath;
	currentPlayerWindow = createPlayerWindow(window, projectPath);
});

ipcMain.handle(CHANNELS.invoke.updateMaxMinIcon, (event) => {
	const window = getWindowFromEvent(event);
	return window.isMaximized()
		? 'maximize'
		: window.isFullScreen()
			? 'enter-full-screen'
			: 'unmaximize';
});

ipcMain.handle(CHANNELS.invoke.showOpenDialog, (event, options) => {
	const window = getWindowFromEvent(event);
	return dialog.showOpenDialog(window, options);
});

ipcMain.handle(CHANNELS.invoke.showSaveDialog, (event, options) => {
	const window = getWindowFromEvent(event);
	return dialog.showSaveDialog(window, options);
});

// 渲染进程侧 `await` 得到的是可捕获的错误而不是同步异常
const trashItem = async (filePath: string) => {
	const safePath = resolveIpcPath(filePath);
	if (safePath === null) throw new Error('invalid file path');
	return shell.trashItem(safePath);
};

ipcMain.handle(CHANNELS.invoke.trashItem, (_event, filePath) => {
	return trashItem(filePath);
});

interface DownloadOptions {
	id: string;
	url: string;
	outputPath: string;
	method?: string;
}

const activeDownloads = new Map<string, ReturnType<typeof net.request>>();
const canceledDownloads = new Set<string>();

ipcMain.handle(CHANNELS.invoke.downloadFile, async (event, options: DownloadOptions) => {
	if (typeof options?.id !== 'string' || options.id.length === 0) {
		throw new Error('invalid download id');
	}
	const outputPath = resolveIpcPath(options.outputPath);
	if (outputPath === null) throw new Error('invalid download path');
	let url: URL;
	try {
		url = new URL(options.url);
	} catch {
		throw new Error('invalid download url');
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		throw new Error('invalid download url');
	}
	await FSP.mkdir(path.dirname(outputPath), { recursive: true });
	return new Promise<string>((resolve, reject) => {
		const { id } = options;
		const request = net.request({
			url: url.toString(),
			method: options.method ?? 'GET',
			redirect: 'follow'
		});
		const file = createWriteStream(outputPath);
		let settled = false;
		let received = 0;
		const cleanup = () => {
			activeDownloads.delete(id);
			canceledDownloads.delete(id);
		};
		const fail = (error: unknown) => {
			if (settled) return;
			settled = true;
			const canceled = canceledDownloads.has(id);
			cleanup();
			file.destroy();
			void FSP.unlink(outputPath).catch(() => undefined);
			reject(canceled ? new Error('下载已取消') : error);
		};
		file.on('error', fail);
		request.on('error', fail);
		request.on('response', (response) => {
			if (response.statusCode >= 400) {
				fail(new Error(`下载失败：HTTP ${response.statusCode}`));
				return;
			}
			const total = Number(response.headers['content-length'] ?? 0);
			response.on('data', (chunk: Buffer) => {
				received += chunk.length;
				if (!file.write(chunk)) {
					const stream = response as unknown as NodeJS.ReadableStream;
					stream.pause();
					file.once('drain', () => stream.resume());
				}
				if (!event.sender.isDestroyed()) {
					event.sender.send(CHANNELS.send.resourceDownloadProgress, {
						id,
						loaded: received,
						total
					});
				}
			});
			response.on('end', () => {
				file.end(() => {
					if (settled) return;
					settled = true;
					cleanup();
					resolve(outputPath);
				});
			});
			response.on('error', fail);
		});
		activeDownloads.set(id, request);
		request.end();
	});
});

ipcMain.handle(CHANNELS.invoke.cancelDownload, (_event, id: string) => {
	const request = activeDownloads.get(id);
	if (!request) return false;
	canceledDownloads.add(id);
	activeDownloads.delete(id);
	request.abort();
	return true;
});

ipcMain.handle(
	CHANNELS.invoke.fetchJson,
	(
		_event,
		options: { url: string; headers?: Record<string, string> }
	): Promise<{ status: number; data: unknown; headers: Record<string, string> }> => {
		let url: URL;
		try {
			url = new URL(options?.url);
		} catch {
			throw new Error('invalid fetch url');
		}
		if (url.protocol !== 'https:' && url.protocol !== 'http:') {
			throw new Error('invalid fetch url');
		}
		return new Promise((resolve, reject) => {
			const request = net.request({ url: url.toString(), method: 'GET', redirect: 'follow' });
			for (const [key, value] of Object.entries(options.headers ?? {})) {
				request.setHeader(key, value);
			}
			request.on('response', (response) => {
				const chunks: Buffer[] = [];
				let size = 0;
				response.on('data', (chunk: Buffer) => {
					size += chunk.length;
					if (size > 16 * 1024 * 1024) {
						request.abort();
						reject(new Error('fetch response too large'));
						return;
					}
					chunks.push(chunk);
				});
				response.on('end', () => {
					const text = Buffer.concat(chunks).toString('utf8');
					let data: unknown = text;
					try {
						data = text ? JSON.parse(text) : null;
					} catch {
						data = text;
					}
					const headers: Record<string, string> = {};
					for (const [key, value] of Object.entries(response.headers)) {
						headers[key] = Array.isArray(value) ? value.join(', ') : String(value);
					}
					resolve({ status: response.statusCode, data, headers });
				});
				response.on('error', reject);
			});
			request.on('error', reject);
			request.end();
		});
	}
);

ipcMain.on(CHANNELS.on.setDevicePixelRatio, (event, ratio) => {
	const window = getWindowFromEvent(event);
	if (process.platform === 'darwin') {
		if (window.isMaximized() || window.isFullScreen()) {
			return;
		}
	}
	const bounds = window.getContentBounds();
	const config = (
		window as BrowserWindow &
			BrowserWindowExtension & { config?: { width: number; height: number } }
	).config;
	if (!config) return;
	const width = Math.round(config.width / ratio);
	const height = Math.round(config.height / ratio);
	const x = bounds.x + ((bounds.width - width) >> 1);
	const y = bounds.y + ((bounds.height - height) >> 1);
	window.setContentBounds({ x, y, width, height });
});

ipcMain.on(CHANNELS.on.openDevTools, (event) => {
	event.sender.openDevTools();
});

ipcMain.on(CHANNELS.on.setDisplayMode, (event, display) => {
	const window = getWindowFromEvent(event);
	switch (display) {
		case 'windowed':
			if (window.isFullScreen()) {
				window.setFullScreen(false);
			}
			if (window.isMaximized()) {
				window.unmaximize();
			}
			break;
		case 'maximized':
			if (window.isFullScreen()) {
				window.setFullScreen(false);
			}
			if (!window.isMaximized()) {
				window.maximize();
			}
			break;
		case 'fullscreen':
			if (!window.isFullScreen()) {
				window.setFullScreen(true);
			}
			break;
	}
});

ipcMain.on(CHANNELS.on.getCommandLineSwitch, (event, name) => {
	event.returnValue = app.commandLine.getSwitchValue(name);
});

ipcMain.on(CHANNELS.on.addCommandLineSwitch, (_event, name, value) => {
	if (value) {
		app.commandLine.appendSwitch(name, value);
	} else {
		app.commandLine.appendSwitch(name);
	}
});

ipcMain.on(CHANNELS.on.removeCommandLineSwitch, (_event, name) => {
	app.commandLine.removeSwitch(name);
});

ipcMain.on(CHANNELS.on.hasCommandLineSwitch, (event, name) => {
	event.returnValue = app.commandLine.hasSwitch(name);
});

ipcMain.handle(CHANNELS.invoke.relaunchApp, async (event) => {
	try {
		const window = getWindowFromEvent(event);
		if (currentPlayerWindow) {
			const playerWindow = currentPlayerWindow;
			return await new Promise((resolve) => {
				playerWindow.once('closed', () => {
					currentPlayerWindow = createPlayerWindow(window, currentprojectPath);
					resolve({ success: true });
				});
				playerWindow.destroy();
			});
		}
		currentPlayerWindow = createPlayerWindow(window, currentprojectPath);
		return { success: true };
	} catch (error) {
		return { success: false, message: (error as Error).message };
	}
});

ipcMain.handle(CHANNELS.invoke.buildApk, (event, config) => {
	const send = (data: { done: boolean; msg: string }) => {
		const sender = event.sender;
		if (!sender.isDestroyed()) sender.send(CHANNELS.send.apkLog, data);
	};
	if (apkProcessor.isBuilding()) {
		send({
			done: true,
			msg: `当前已有构建任务正在进行中`
		});
		return;
	}
	try {
		void apkProcessor.main({
			config,
			onProgress: (step: string, percentage: number, isError?: boolean) => {
				if (isError) {
					send({
						done: true,
						msg: `[${percentage}%] 错误: ${step}`
					});
				} else {
					const data = {
						done: false,
						msg: `[${percentage}%] 进度: ${step}`
					};
					if (Number(step) == 100) {
						data.done = true;
					}
					send(data);
				}
			}
		});
	} catch (err) {
		send({
			done: true,
			msg: `错误: ${String(err)}`
		});
	}
});

ipcMain.on(CHANNELS.on.isBuildingApk, (event) => {
	event.returnValue = apkProcessor.isBuilding();
});

ipcMain.handle(CHANNELS.invoke.stopBuildApk, () => {
	apkProcessor.abortBuild();
});

ipcMain.on(CHANNELS.on.startTsc, (_event, projectDir) => {
	startTSC(path.normalize(projectDir));
});

ipcMain.on(CHANNELS.on.stopTsc, () => {
	stopTSC();
});

ipcMain.handle(CHANNELS.invoke.tscFile, async (_event, code) => {
	return compileTscFile(code);
});

const validateJavaScript = (code: string): { error?: string } => {
	try {
		const ast = (
			uglifyJs as unknown as {
				parse(
					source: string,
					options?: { bare_returns?: boolean }
				): { body?: Array<{ TYPE?: string }> };
			}
		).parse(code, { bare_returns: true });
		const hasModuleSyntax = ast.body?.some(
			(node) =>
				node.TYPE === 'Import' ||
				node.TYPE === 'ExportDeclaration' ||
				node.TYPE === 'ExportDefault' ||
				node.TYPE === 'ExportForeign' ||
				node.TYPE === 'ExportReferences'
		);
		if (hasModuleSyntax) {
			return { error: 'Cannot use import or export in script.' };
		}
		return {};
	} catch (error) {
		return { error: (error as Error).message };
	}
};

ipcMain.handle(CHANNELS.invoke.validateJavaScript, (_event, code) => {
	if (typeof code !== 'string') return { error: 'Invalid script.' };
	return validateJavaScript(code);
});

ipcMain.handle(CHANNELS.invoke.minifyJavaScript, (_event, code) => {
	if (typeof code !== 'string') return { error: 'Invalid script.' };
	try {
		const result = uglifyJs.minify(code, {
			mangle: {
				toplevel: false,
				eval: true,
				keep_fnames: false
			},
			compress: {
				sequences: true,
				properties: true,
				booleans: true,
				if_return: true,
				join_vars: true
			},
			output: {
				beautify: false
			},
			sourceMap: false
		});
		if (result.error) {
			return { error: result.error.message ?? String(result.error) };
		}
		return { code: result.code };
	} catch (error) {
		return { error: (error as Error).message };
	}
});

ipcMain.handle(CHANNELS.invoke.pluginInstall, async (event, rawOptions) => {
	const options =
		rawOptions && typeof rawOptions === 'object' ? (rawOptions as PluginInstallRequest) : {};
	let packagePath = typeof options.path === 'string' ? options.path : '';
	if (packagePath === '') {
		const window = getWindowFromEvent(event);
		const result = await dialog.showOpenDialog(window, {
			properties: ['openFile'],
			filters: [{ name: 'Yami Plugin', extensions: ['yami-plugin', 'zip'] }]
		});
		if (result.canceled || result.filePaths.length === 0) {
			return { ok: false, cancelled: true };
		}
		packagePath = result.filePaths[0];
	}
	return installPluginPackage(packagePath, {
		editorVersion: app.getVersion(),
		trustedKeys: parseTrustedKeys(process.env.YAMI_PLUGIN_TRUSTED_KEYS),
		requireSignature:
			process.env.YAMI_PLUGIN_REQUIRE_SIGNATURE === '1' || options.requireSignature === true
	});
});

ipcMain.handle(CHANNELS.invoke.pluginUninstall, async (_event, id) => {
	if (typeof id !== 'string') return { ok: false, error: '插件 id 非法' };
	return uninstallPlugin(id);
});

ipcMain.handle(CHANNELS.invoke.pluginListInstalled, async () => {
	return listInstalledPlugins();
});

ipcMain.handle(CHANNELS.invoke.pluginDiscover, async () => {
	return discoverInstalledPluginSources();
});
