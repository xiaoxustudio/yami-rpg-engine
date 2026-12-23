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
import { spawn } from 'node:child_process';
import { getServerState, startServer, toQrcode, getLocalIp } from './services/server.ts';
import { toExcel, fromExcel } from './services/excel.ts';
import { startTSC, stopTSC, compileTscFile } from './services/tsc.ts';
import { getWindowFromEvent, createPlayerWindow } from './window-manager.ts';
import * as apkProcessor from './apk.ts';
import uglifyJs from 'uglify-js';
import { isChannelAllowedForSender } from './ipc-security.ts';

type InvokeListener = Parameters<typeof ipcMain.handle>[1];
type EventListener = Parameters<typeof ipcMain.on>[1];

const handleInvoke = (channel: string, listener: InvokeListener): void => {
	ipcMain.handle(channel, async (event, ...args) => {
		if (!isChannelAllowedForSender(channel, event.sender)) {
			throw new Error(`[yami] IPC channel "${channel}" is not allowed for this window`);
		}
		return listener(event, ...args);
	});
};

const handleEvent = (channel: string, listener: EventListener): void => {
	ipcMain.on(channel, (event, ...args) => {
		if (!isChannelAllowedForSender(channel, event.sender)) return;
		listener(event, ...args);
	});
};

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

handleEvent(CHANNELS.on.getServerState, (event) => {
	event.returnValue = getServerState();
});

handleInvoke(CHANNELS.invoke.startServer, (event, config) => {
	return startServer(event, config);
});

handleInvoke(CHANNELS.invoke.toQrcode, (_event, url) => {
	return toQrcode(url);
});

handleInvoke(CHANNELS.invoke.getLocalIp, () => {
	return getLocalIp();
});

handleInvoke(CHANNELS.invoke.toExcel, (event, body) => {
	return toExcel(event, body);
});

handleInvoke(CHANNELS.invoke.fromExcel, (event) => {
	return fromExcel(event);
});

handleEvent(CHANNELS.on.getDirPathSync, (event, location) => {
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

handleInvoke(CHANNELS.invoke.getDirPath, (_event, location) => {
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

handleInvoke(CHANNELS.invoke.writeFile, (_event, filePath, text, check) => {
	return protectPromise(writeFile(filePath, text, check));
});

handleInvoke(CHANNELS.invoke.waitWriteFile, () => {
	return Promise.allSettled(promises);
});

handleEvent(CHANNELS.on.clipboardHas, (event, format: string) => {
	const buffer = clipboard.readBuffer(format);
	event.returnValue = buffer.length !== 0;
});
handleEvent(CHANNELS.on.clipboardRead, (event, format: string) => {
	const buffer = clipboard.readBuffer(format);
	const string = buffer.toString();
	try {
		event.returnValue = string ? JSON.parse(string) : null;
	} catch {
		event.returnValue = null;
	}
});
handleEvent(CHANNELS.on.clipboardReadText, (event) => {
	event.returnValue = clipboard.readText();
});
handleEvent(CHANNELS.on.clipboardWriteText, (event, text: string) => {
	clipboard.writeText(text);
	event.returnValue = undefined;
});
handleEvent(CHANNELS.on.clipboardWrite, (event, format: string, object: unknown) => {
	const string = JSON.stringify(object);
	const buffer = Buffer.from(string);
	clipboard.writeBuffer(format, buffer);
	event.returnValue = undefined;
});

handleEvent(CHANNELS.on.minimizeWindow, (event) => {
	const window = getWindowFromEvent(event);
	if (window.isMinimized()) {
		window.restore();
	} else {
		window.minimize();
	}
});

handleEvent(CHANNELS.on.maximizeWindow, (event) => {
	const window = getWindowFromEvent(event);
	if (!window.isFullScreen()) {
		if (window.isMaximized()) {
			window.unmaximize();
		} else {
			window.maximize();
		}
	}
});

handleEvent(CHANNELS.on.closeWindow, (event) => {
	const window = getWindowFromEvent(event);
	window.close();
});

handleEvent(CHANNELS.on.preventCloseWindow, (event) => {
	const window = getWindowFromEvent(event);
	window.cancelForceClose?.();
});

handleEvent(CHANNELS.on.forceCloseWindow, (event) => {
	const window = getWindowFromEvent(event);
	window.stopCloseEvent = true;
	window.close();
});

handleEvent(CHANNELS.on.toggleFullScreen, (event) => {
	const window = getWindowFromEvent(event);
	window.setFullScreen(!window.isFullScreen());
});

handleEvent(CHANNELS.on.openPath, (_event, targetPath) => {
	const safePath = resolveIpcPath(targetPath);
	if (safePath === null) return;
	void shell.openPath(safePath);
});

handleEvent(CHANNELS.on.openWithApplication, (_event, command, args) => {
	if (typeof command !== 'string' || command.length === 0 || command.includes('\0')) return;
	const list = Array.isArray(args)
		? args.filter(
				(entry): entry is string => typeof entry === 'string' && !entry.includes('\0')
			)
		: [];
	const child = spawn(command, list, { detached: true, stdio: 'ignore' });
	child.unref();
});

handleEvent(CHANNELS.on.openVscode, (_event, scriptPath, line, column) => {
	const normalized = resolveIpcPath(scriptPath);
	if (normalized === null) return;
	const url = `${normalized}:${Number(line) || 0}:${Number(column) || 0}`.replace(/[?#]/g, '');
	void shell.openExternal(`vscode://file/${url}`);
});

handleEvent(CHANNELS.on.showItemInFolder, (_event, filePath) => {
	const safePath = resolveIpcPath(filePath);
	if (safePath === null) return;
	shell.showItemInFolder(safePath);
});

let currentprojectPath = '';
let currentPlayerWindow: (BrowserWindow & BrowserWindowExtension) | null = null;
handleEvent(CHANNELS.on.createPlayerWindow, (event, projectPath) => {
	const window = getWindowFromEvent(event);
	const player = createPlayerWindow(window, projectPath);
	if (!player) return;
	currentprojectPath = projectPath;
	currentPlayerWindow = player;
});

handleInvoke(CHANNELS.invoke.updateMaxMinIcon, (event) => {
	const window = getWindowFromEvent(event);
	return window.isMaximized()
		? 'maximize'
		: window.isFullScreen()
			? 'enter-full-screen'
			: 'unmaximize';
});

handleInvoke(CHANNELS.invoke.showOpenDialog, (event, options) => {
	const window = getWindowFromEvent(event);
	return dialog.showOpenDialog(window, options);
});

handleInvoke(CHANNELS.invoke.showSaveDialog, (event, options) => {
	const window = getWindowFromEvent(event);
	return dialog.showSaveDialog(window, options);
});

// 渲染进程侧 `await` 得到的是可捕获的错误而不是同步异常
const trashItem = async (filePath: string) => {
	const safePath = resolveIpcPath(filePath);
	if (safePath === null) throw new Error('invalid file path');
	return shell.trashItem(safePath);
};

handleInvoke(CHANNELS.invoke.trashItem, (_event, filePath) => {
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

handleInvoke(CHANNELS.invoke.downloadFile, async (event, options: DownloadOptions) => {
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

handleInvoke(CHANNELS.invoke.cancelDownload, (_event, id: string) => {
	const request = activeDownloads.get(id);
	if (!request) return false;
	canceledDownloads.add(id);
	activeDownloads.delete(id);
	request.abort();
	return true;
});

handleInvoke(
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

handleEvent(CHANNELS.on.setDevicePixelRatio, (event, ratio) => {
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

handleEvent(CHANNELS.on.openDevTools, (event) => {
	event.sender.openDevTools();
});

handleEvent(CHANNELS.on.setDisplayMode, (event, display) => {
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

handleEvent(CHANNELS.on.getCommandLineSwitch, (event, name) => {
	event.returnValue = app.commandLine.getSwitchValue(name);
});

handleEvent(CHANNELS.on.addCommandLineSwitch, (_event, name, value) => {
	if (value) {
		app.commandLine.appendSwitch(name, value);
	} else {
		app.commandLine.appendSwitch(name);
	}
});

handleEvent(CHANNELS.on.removeCommandLineSwitch, (_event, name) => {
	app.commandLine.removeSwitch(name);
});

handleEvent(CHANNELS.on.hasCommandLineSwitch, (event, name) => {
	event.returnValue = app.commandLine.hasSwitch(name);
});

handleInvoke(CHANNELS.invoke.relaunchApp, async (event) => {
	try {
		const window = getWindowFromEvent(event);
		if (currentPlayerWindow) {
			const playerWindow = currentPlayerWindow;
			return await new Promise((resolve) => {
				playerWindow.once('closed', () => {
					const next = createPlayerWindow(window, currentprojectPath);
					currentPlayerWindow = next;
					resolve(
						next
							? { success: true }
							: { success: false, message: 'invalid project directory' }
					);
				});
				playerWindow.destroy();
			});
		}
		const next = createPlayerWindow(window, currentprojectPath);
		currentPlayerWindow = next;
		return next ? { success: true } : { success: false, message: 'invalid project directory' };
	} catch (error) {
		return { success: false, message: (error as Error).message };
	}
});

handleInvoke(CHANNELS.invoke.buildApk, (event, config) => {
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

handleEvent(CHANNELS.on.isBuildingApk, (event) => {
	event.returnValue = apkProcessor.isBuilding();
});

handleInvoke(CHANNELS.invoke.stopBuildApk, () => {
	apkProcessor.abortBuild();
});

handleEvent(CHANNELS.on.startTsc, (_event, projectDir) => {
	startTSC(path.normalize(projectDir));
});

handleEvent(CHANNELS.on.stopTsc, () => {
	stopTSC();
});

handleInvoke(CHANNELS.invoke.tscFile, async (_event, code) => {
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

handleInvoke(CHANNELS.invoke.validateJavaScript, (_event, code) => {
	if (typeof code !== 'string') return { error: 'Invalid script.' };
	return validateJavaScript(code);
});

handleInvoke(CHANNELS.invoke.minifyJavaScript, (_event, code) => {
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

handleInvoke(CHANNELS.invoke.pluginInstall, async (event, rawOptions) => {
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

handleInvoke(CHANNELS.invoke.pluginUninstall, async (_event, id) => {
	if (typeof id !== 'string') return { ok: false, error: '插件 id 非法' };
	return uninstallPlugin(id);
});

handleInvoke(CHANNELS.invoke.pluginListInstalled, async () => {
	return listInstalledPlugins();
});

handleInvoke(CHANNELS.invoke.pluginDiscover, async () => {
	return discoverInstalledPluginSources({
		editorVersion: app.getVersion(),
		trustedKeys: parseTrustedKeys(process.env.YAMI_PLUGIN_TRUSTED_KEYS),
		requireSignature: process.env.YAMI_PLUGIN_REQUIRE_SIGNATURE === '1'
	});
});
