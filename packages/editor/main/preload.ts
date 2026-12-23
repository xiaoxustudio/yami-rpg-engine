import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { CHANNELS } from '../src/services/ipc/channels.ts';
import { SEND_CHANNELS } from '../src/services/ipc/preload-api.ts';
import type { DirLocation, ServerConfig, ToExcelBody } from '../src/services/ipc/channels.ts';
import type {
	DisplayMode,
	SendChannel,
	YamiBridgeApi,
	YamiEventApi,
	YamiFilesApi,
	YamiInvokeApi,
	YamiSendApi,
	YamiSyncApi
} from '../src/services/ipc/preload-api.ts';
import { installPluginSandboxBridge } from './plugin-sandbox-bridge.ts';
import { installNodeFacade } from './node-facade.ts';
import { installZipBridge } from './zip-bridge.ts';

const isSendChannel = (channel: string): channel is SendChannel =>
	SEND_CHANNELS.includes(channel as SendChannel);

const invoke: YamiInvokeApi = {
	startServer: (config: ServerConfig) => ipcRenderer.invoke(CHANNELS.invoke.startServer, config),
	stopServer: () => ipcRenderer.invoke(CHANNELS.invoke.stopServer),
	toQrcode: (url: string) => ipcRenderer.invoke(CHANNELS.invoke.toQrcode, url),
	getLocalIp: () => ipcRenderer.invoke(CHANNELS.invoke.getLocalIp),
	toExcel: (body: ToExcelBody) => ipcRenderer.invoke(CHANNELS.invoke.toExcel, body),
	fromExcel: () => ipcRenderer.invoke(CHANNELS.invoke.fromExcel),
	getDirPath: (location: DirLocation) => ipcRenderer.invoke(CHANNELS.invoke.getDirPath, location),
	writeFile: (filePath: string, text: string | Uint8Array, check?: boolean) =>
		ipcRenderer.invoke(CHANNELS.invoke.writeFile, filePath, text, check),
	waitWriteFile: () => ipcRenderer.invoke(CHANNELS.invoke.waitWriteFile),
	buildApk: (config: Record<string, unknown>) =>
		ipcRenderer.invoke(CHANNELS.invoke.buildApk, config),
	stopBuildApk: () => ipcRenderer.invoke(CHANNELS.invoke.stopBuildApk),
	tscFile: (code: string) => ipcRenderer.invoke(CHANNELS.invoke.tscFile, code),
	validateJavaScript: (code: string) =>
		ipcRenderer.invoke(CHANNELS.invoke.validateJavaScript, code),
	minifyJavaScript: (code: string) => ipcRenderer.invoke(CHANNELS.invoke.minifyJavaScript, code),
	updateMaxMinIcon: () => ipcRenderer.invoke(CHANNELS.invoke.updateMaxMinIcon),
	showOpenDialog: (options: unknown) =>
		ipcRenderer.invoke(CHANNELS.invoke.showOpenDialog, options),
	showSaveDialog: (options: unknown) =>
		ipcRenderer.invoke(CHANNELS.invoke.showSaveDialog, options),
	trashItem: (filePath: string) => ipcRenderer.invoke(CHANNELS.invoke.trashItem, filePath),
	downloadFile: (options: { id: string; url: string; outputPath: string; method?: string }) =>
		ipcRenderer.invoke(CHANNELS.invoke.downloadFile, options),
	cancelDownload: (id: string) => ipcRenderer.invoke(CHANNELS.invoke.cancelDownload, id),
	fetchJson: (options: { url: string; headers?: Record<string, string> }) =>
		ipcRenderer.invoke(CHANNELS.invoke.fetchJson, options),
	aiChatStart: (request: import('../src/services/ipc/ai-api.ts').AiChatRequest) =>
		ipcRenderer.invoke(CHANNELS.invoke.aiChatStart, request),
	aiChatAbort: (streamId: string) => ipcRenderer.invoke(CHANNELS.invoke.aiChatAbort, streamId),
	aiChatTest: (request: { config: import('../src/services/ipc/ai-api.ts').AiChatConfig }) =>
		ipcRenderer.invoke(CHANNELS.invoke.aiChatTest, request),
	relaunchApp: () => ipcRenderer.invoke(CHANNELS.invoke.relaunchApp),
	updaterGetState: () => ipcRenderer.invoke(CHANNELS.invoke.updaterGetState),
	updaterCheck: () => ipcRenderer.invoke(CHANNELS.invoke.updaterCheck),
	updaterDownload: () => ipcRenderer.invoke(CHANNELS.invoke.updaterDownload),
	updaterInstall: () => ipcRenderer.invoke(CHANNELS.invoke.updaterInstall),
	pluginInstall: (options) => ipcRenderer.invoke(CHANNELS.invoke.pluginInstall, options),
	pluginUninstall: (id) => ipcRenderer.invoke(CHANNELS.invoke.pluginUninstall, id),
	pluginListInstalled: () => ipcRenderer.invoke(CHANNELS.invoke.pluginListInstalled),
	pluginDiscover: () => ipcRenderer.invoke(CHANNELS.invoke.pluginDiscover)
};

const sync: YamiSyncApi = {
	getServerState: () => ipcRenderer.sendSync(CHANNELS.on.getServerState),
	getDirPathSync: (location: DirLocation) =>
		ipcRenderer.sendSync(CHANNELS.on.getDirPathSync, location),
	clipboardHas: (format: string) => ipcRenderer.sendSync(CHANNELS.on.clipboardHas, format),
	clipboardRead: (format: string) => ipcRenderer.sendSync(CHANNELS.on.clipboardRead, format),
	clipboardReadText: () => ipcRenderer.sendSync(CHANNELS.on.clipboardReadText),
	clipboardWrite: (format: string, object: unknown) =>
		ipcRenderer.sendSync(CHANNELS.on.clipboardWrite, format, object),
	clipboardWriteText: (text: string) =>
		ipcRenderer.sendSync(CHANNELS.on.clipboardWriteText, text),
	isBuildingApk: () => ipcRenderer.sendSync(CHANNELS.on.isBuildingApk),
	getCommandLineSwitch: (name: string) =>
		ipcRenderer.sendSync(CHANNELS.on.getCommandLineSwitch, name),
	hasCommandLineSwitch: (name: string) =>
		ipcRenderer.sendSync(CHANNELS.on.hasCommandLineSwitch, name)
};

const send: YamiSendApi = {
	minimizeWindow: () => ipcRenderer.send(CHANNELS.on.minimizeWindow),
	maximizeWindow: () => ipcRenderer.send(CHANNELS.on.maximizeWindow),
	closeWindow: () => ipcRenderer.send(CHANNELS.on.closeWindow),
	preventCloseWindow: () => ipcRenderer.send(CHANNELS.on.preventCloseWindow),
	forceCloseWindow: () => ipcRenderer.send(CHANNELS.on.forceCloseWindow),
	toggleFullScreen: () => ipcRenderer.send(CHANNELS.on.toggleFullScreen),
	openPath: (targetPath: string) => ipcRenderer.send(CHANNELS.on.openPath, targetPath),
	openWithApplication: (command: string, args: string[]) =>
		ipcRenderer.send(CHANNELS.on.openWithApplication, command, args),
	openVscode: (scriptPath: string, line: number, column: number) =>
		ipcRenderer.send(CHANNELS.on.openVscode, scriptPath, line, column),
	showItemInFolder: (filePath: string) =>
		ipcRenderer.send(CHANNELS.on.showItemInFolder, filePath),
	createPlayerWindow: (projectPath: string) =>
		ipcRenderer.send(CHANNELS.on.createPlayerWindow, projectPath),
	setDevicePixelRatio: (ratio: number) =>
		ipcRenderer.send(CHANNELS.on.setDevicePixelRatio, ratio),
	openDevTools: () => ipcRenderer.send(CHANNELS.on.openDevTools),
	setDisplayMode: (display: DisplayMode) => ipcRenderer.send(CHANNELS.on.setDisplayMode, display),
	startTsc: (projectDir: string) => ipcRenderer.send(CHANNELS.on.startTsc, projectDir),
	stopTsc: () => ipcRenderer.send(CHANNELS.on.stopTsc),
	addCommandLineSwitch: (name: string, value?: string) =>
		ipcRenderer.send(CHANNELS.on.addCommandLineSwitch, name, value),
	removeCommandLineSwitch: (name: string) =>
		ipcRenderer.send(CHANNELS.on.removeCommandLineSwitch, name)
};

const events: YamiEventApi = {
	on: (channel: SendChannel, listener: (...args: unknown[]) => void) => {
		if (!isSendChannel(channel)) return;
		ipcRenderer.on(channel, listener);
	},
	once: (channel: SendChannel, listener: (...args: unknown[]) => void) => {
		if (!isSendChannel(channel)) return;
		ipcRenderer.once(channel, listener);
	},
	off: (channel: SendChannel, listener: (...args: unknown[]) => void) => {
		if (!isSendChannel(channel)) return;
		ipcRenderer.removeListener(channel, listener);
	}
};

const files: YamiFilesApi = {
	getPathForFile: (file: File) => {
		try {
			if (typeof webUtils?.getPathForFile === 'function') {
				return webUtils.getPathForFile(file);
			}
		} catch {
			return (file as File & { path?: string }).path ?? '';
		}
		return (file as File & { path?: string }).path ?? '';
	}
};

const api: YamiBridgeApi = { invoke, sync, send, events, files };

if (process.contextIsolated) {
	contextBridge.exposeInMainWorld('yami', api);
} else {
	window.yami = api;
}
installNodeFacade();
installZipBridge();
installPluginSandboxBridge();

/**
 * 未捕获错误 / 未处理 rejection 的兜底上报。
 *
 * ⚠️ ResizeObserver 的口径必须与 `src/main.ts` 的抑制器一致：本监听器注册**更早**，
 * 不过滤就会抢在抑制器之前把这条循环上限告警打成 console.error。
 */
const isResizeObserverNoise = (message: string): boolean =>
	message === 'ResizeObserver loop limit exceeded';

window.addEventListener('error', (event: ErrorEvent) => {
	if (isResizeObserverNoise(event.message)) return;
	console.error(
		'[Uncaught Error]',
		event.error?.stack ?? event.message,
		'@',
		`${event.filename}:${event.lineno}:${event.colno}`
	);
});

window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
	const reason = event.reason as Error | undefined;
	console.error('[Unhandled Rejection]', reason?.stack ?? event.reason);
});
