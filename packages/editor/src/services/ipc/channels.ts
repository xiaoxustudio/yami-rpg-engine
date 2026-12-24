export const CHANNELS = {
	invoke: {
		startServer: 'start-server',
		stopServer: 'stop-server',
		toQrcode: 'to-qrcode',
		getLocalIp: 'get-local-ip',
		toExcel: 'to-excel',
		fromExcel: 'from-excel',
		getDirPath: 'get-dir-path',
		writeFile: 'write-file',
		waitWriteFile: 'wait-write-file',
		buildApk: 'build-apk',
		stopBuildApk: 'stop-build-apk',
		tscFile: 'tsc-file',
		validateJavaScript: 'validate-javascript',
		minifyJavaScript: 'minify-javascript',
		updateMaxMinIcon: 'update-max-min-icon',
		showOpenDialog: 'show-open-dialog',
		showSaveDialog: 'show-save-dialog',
		trashItem: 'trash-item',
		downloadFile: 'download-file',
		cancelDownload: 'cancel-download',
		fetchJson: 'fetch-json',
		aiChatStart: 'ai-chat-start',
		aiChatAbort: 'ai-chat-abort',
		aiChatTest: 'ai-chat-test',
		relaunchApp: 'relaunch-app',
		updaterGetState: 'updater-get-state',
		updaterCheck: 'updater-check',
		updaterDownload: 'updater-download',
		updaterInstall: 'updater-install',
		pluginInstall: 'plugin-install',
		pluginUninstall: 'plugin-uninstall',
		pluginListInstalled: 'plugin-list-installed',
		pluginDiscover: 'plugin-discover'
	},
	on: {
		getServerState: 'get-server-state',
		getDirPathSync: 'get-dir-path-sync',
		clipboardHas: 'clipboard-has',
		clipboardRead: 'clipboard-read',
		clipboardReadText: 'clipboard-read-text',
		clipboardWrite: 'clipboard-write',
		clipboardWriteText: 'clipboard-write-text',
		isBuildingApk: 'isBuilding-apk',
		startTsc: 'start-tsc',
		stopTsc: 'stop-tsc',
		minimizeWindow: 'minimize-window',
		maximizeWindow: 'maximize-window',
		closeWindow: 'close-window',
		preventCloseWindow: 'prevent-close-window',
		forceCloseWindow: 'force-close-window',
		toggleFullScreen: 'toggle-full-screen',
		openPath: 'open-path',
		openWithApplication: 'open-with-application',
		openVscode: 'open-vscode',
		showItemInFolder: 'show-item-in-folder',
		createPlayerWindow: 'create-player-window',
		setDevicePixelRatio: 'set-device-pixel-ratio',
		openDevTools: 'open-devTools',
		setDisplayMode: 'set-display-mode',
		getCommandLineSwitch: 'get-command-line-switch',
		addCommandLineSwitch: 'add-command-line-switch',
		removeCommandLineSwitch: 'remove-command-line-switch',
		hasCommandLineSwitch: 'has-command-line-switch'
	},
	send: {
		maximize: 'maximize',
		unmaximize: 'unmaximize',
		enterFullScreen: 'enter-full-screen',
		leaveFullScreen: 'leave-full-screen',
		beforeCloseWindow: 'before-close-window',
		apkLog: 'apk-log',
		tscLog: 'tsc-log',
		playerWindowClosed: 'player-window-closed',
		resourceDownloadProgress: 'resource-download-progress',
		aiChatDelta: 'ai-chat-delta',
		aiChatDone: 'ai-chat-done',
		aiChatError: 'ai-chat-error',
		updaterState: 'updater-state'
	}
} as const;

export interface ServerConfig {
	path: string;
	port: number;
}

export interface ToExcelBody {
	langs: string[];
	list: unknown[];
}

export type DirLocation = 'appData' | 'documents' | 'desktop' | 'appPath';

export type WriteFileCheck = boolean | undefined;

export type TscFileCode = string;

export type StartTscProjectDir = string;

export interface PluginInstallRequest {
	path?: string;
	requireSignature?: boolean;
}

export interface PluginInstallResult {
	ok: boolean;
	pluginId?: string;
	version?: string;
	dir?: string;
	updated?: boolean;
	cancelled?: boolean;
	error?: string;
	code?: string;
}

export interface InstalledPluginInfo {
	id: string;
	version: string;
	displayName: string;
	dir: string;
}

export interface PluginUninstallResult {
	ok: boolean;
	removed?: boolean;
	error?: string;
	code?: string;
}

export interface InstalledPluginSourceInfo {
	id: string;
	version: string;
	displayName: string;
	dir: string;
	dirName: string;
	entry?: string;
	style?: string;
	manifest: Record<string, unknown>;
}
