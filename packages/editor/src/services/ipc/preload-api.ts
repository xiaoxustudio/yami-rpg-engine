import type {
	DirLocation,
	InstalledPluginInfo,
	InstalledPluginSourceInfo,
	PluginInstallRequest,
	PluginInstallResult,
	PluginUninstallResult,
	ServerConfig,
	ToExcelBody
} from './channels.ts';
import type { AiChatConfig, AiChatRequest, AiChatTestResult } from './ai-api.ts';
import type { UpdaterState } from './updater-api.ts';

export interface ApkLogEntry {
	done: boolean;
	msg: string;
}

export type DisplayMode = 'windowed' | 'maximized' | 'fullscreen';

export type MaxMinState = 'maximize' | 'unmaximize' | 'enter-full-screen';

export const SEND_CHANNELS = [
	'maximize',
	'unmaximize',
	'enter-full-screen',
	'leave-full-screen',
	'before-close-window',
	'apk-log',
	'tsc-log',
	'player-window-closed',
	'resource-download-progress',
	'ai-chat-delta',
	'ai-chat-done',
	'ai-chat-error',
	'updater-state'
] as const;

export type SendChannel = (typeof SEND_CHANNELS)[number];

export interface YamiInvokeApi {
	startServer(config: ServerConfig): Promise<unknown>;
	stopServer(): Promise<unknown>;
	toQrcode(url: string): Promise<string | undefined>;
	getLocalIp(): Promise<string[]>;
	toExcel(body: ToExcelBody): Promise<unknown>;
	fromExcel(): Promise<Array<import('@app/local/local-window.ts').LocalizationItem>>;
	getDirPath(location: DirLocation): Promise<string | undefined>;
	writeFile(filePath: string, text: string | Uint8Array, check?: boolean): Promise<unknown>;
	waitWriteFile(): Promise<unknown>;
	buildApk(config: Record<string, unknown>): Promise<unknown>;
	stopBuildApk(): Promise<unknown>;
	tscFile(code: string): Promise<{ error?: unknown; res?: string }>;
	validateJavaScript(code: string): Promise<{ error?: string }>;
	minifyJavaScript(code: string): Promise<{ code?: string; error?: string }>;
	updateMaxMinIcon(): Promise<MaxMinState>;
	showOpenDialog(options: unknown): Promise<unknown>;
	showSaveDialog(options: unknown): Promise<unknown>;
	trashItem(filePath: string): Promise<unknown>;
	downloadFile(options: {
		id: string;
		url: string;
		outputPath: string;
		method?: string;
	}): Promise<string>;
	cancelDownload(id: string): Promise<unknown>;
	fetchJson(options: {
		url: string;
		headers?: Record<string, string>;
	}): Promise<{ status: number; data: unknown; headers: Record<string, string> }>;
	aiChatStart(request: AiChatRequest): Promise<{ streamId: string }>;
	aiChatAbort(streamId: string): Promise<boolean>;
	aiChatTest(request: { config: AiChatConfig }): Promise<AiChatTestResult>;
	relaunchApp(): Promise<{ success: boolean; message?: string }>;
	updaterGetState(): Promise<UpdaterState>;
	updaterCheck(): Promise<UpdaterState>;
	updaterDownload(): Promise<UpdaterState>;
	updaterInstall(): Promise<UpdaterState>;
	pluginInstall(options?: PluginInstallRequest): Promise<PluginInstallResult>;
	pluginUninstall(id: string): Promise<PluginUninstallResult>;
	pluginListInstalled(): Promise<InstalledPluginInfo[]>;
	pluginDiscover(): Promise<InstalledPluginSourceInfo[]>;
}

export interface YamiSyncApi {
	getServerState(): boolean;
	getDirPathSync(location: DirLocation): string | undefined;
	clipboardHas(format: string): boolean;
	clipboardRead(format: string): unknown;
	clipboardReadText(): string;
	clipboardWrite(format: string, object: unknown): void;
	clipboardWriteText(text: string): void;
	isBuildingApk(): boolean;
	getCommandLineSwitch(name: string): string;
	hasCommandLineSwitch(name: string): boolean;
}

export interface YamiSendApi {
	minimizeWindow(): void;
	maximizeWindow(): void;
	closeWindow(): void;
	preventCloseWindow(): void;
	forceCloseWindow(): void;
	toggleFullScreen(): void;
	openPath(targetPath: string): void;
	openWithApplication(command: string, args: string[]): void;
	openVscode(scriptPath: string, line: number, column: number): void;
	showItemInFolder(filePath: string): void;
	createPlayerWindow(projectPath: string): void;
	setDevicePixelRatio(ratio: number): void;
	openDevTools(): void;
	setDisplayMode(display: DisplayMode): void;
	startTsc(projectDir: string): void;
	stopTsc(): void;
	addCommandLineSwitch(name: string, value?: string): void;
	removeCommandLineSwitch(name: string): void;
}

export interface YamiEventApi {
	on(channel: SendChannel, listener: (...args: unknown[]) => void): void;
	once(channel: SendChannel, listener: (...args: unknown[]) => void): void;
	off(channel: SendChannel, listener: (...args: unknown[]) => void): void;
}

export interface YamiFilesApi {
	getPathForFile(file: File): string;
}

export interface YamiBridgeApi {
	invoke: YamiInvokeApi;
	sync: YamiSyncApi;
	send: YamiSendApi;
	events: YamiEventApi;
	files: YamiFilesApi;
}
