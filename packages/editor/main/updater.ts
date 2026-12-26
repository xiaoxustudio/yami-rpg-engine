import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { ProgressInfo, UpdateInfo } from 'electron-updater';
import { CHANNELS } from '../src/services/ipc/channels.ts';
import {
	createUpdaterState,
	type UpdaterDisabledReason,
	type UpdaterState
} from '../src/services/ipc/updater-api.ts';
import { requireEditorSender } from './ipc-security.ts';

let started = false;
let state: UpdaterState = createUpdaterState();
let lastProgressBroadcast = 0;

function supportedPlatform(): boolean {
	return process.platform === 'win32' || process.platform === 'linux';
}

function broadcast(): void {
	for (const window of BrowserWindow.getAllWindows()) {
		if (!window.isDestroyed()) {
			window.webContents.send(CHANNELS.send.updaterState, state);
		}
	}
}

function setState(patch: Partial<UpdaterState>, broadcastNow = true): void {
	state = { ...state, ...patch };
	if (broadcastNow) broadcast();
}

function disable(reason: UpdaterDisabledReason): void {
	setState({
		phase: 'disabled',
		disabledReason: reason,
		error: null,
		checkedAt: null
	});
}

function normalizeReleaseNotes(info: UpdateInfo): string | null {
	const notes = info.releaseNotes;
	if (!notes) return null;
	if (typeof notes === 'string') return notes;
	const parts = notes.map((entry) => (entry.note ?? '').trim()).filter((note) => note.length > 0);
	return parts.length > 0 ? parts.join('\n\n') : null;
}

function describeError(error: unknown): string {
	if (error instanceof Error) return error.message;
	return String(error);
}

function applyReleaseInfo(info: UpdateInfo): void {
	setState({
		phase: 'available',
		version: info.version,
		releaseName: info.releaseName ?? `v${info.version}`,
		releaseNotes: normalizeReleaseNotes(info),
		error: null,
		checkedAt: new Date().toISOString()
	});
}

async function checkForUpdates(): Promise<UpdaterState> {
	if (state.phase === 'disabled') return state;
	setState({
		phase: 'checking',
		version: null,
		releaseName: null,
		releaseNotes: null,
		percent: 0,
		bytesPerSecond: 0,
		transferred: 0,
		total: 0,
		error: null
	});
	try {
		await autoUpdater.checkForUpdates();
	} catch (error: unknown) {
		setState({
			phase: 'error',
			error: describeError(error),
			checkedAt: new Date().toISOString()
		});
	}
	return state;
}

async function downloadUpdate(): Promise<UpdaterState> {
	if (state.phase !== 'available') return state;
	setState({ phase: 'downloading', percent: 0, error: null });
	try {
		await autoUpdater.downloadUpdate();
	} catch (error: unknown) {
		setState({ phase: 'error', error: describeError(error) });
	}
	return state;
}

function installUpdate(): UpdaterState {
	if (state.phase === 'downloaded') {
		autoUpdater.quitAndInstall();
	}
	return state;
}

function registerHandlers(): void {
	ipcMain.handle(CHANNELS.invoke.updaterGetState, (event) => {
		requireEditorSender(event.sender);
		return state;
	});
	ipcMain.handle(CHANNELS.invoke.updaterCheck, (event) => {
		requireEditorSender(event.sender);
		return checkForUpdates();
	});
	ipcMain.handle(CHANNELS.invoke.updaterDownload, (event) => {
		requireEditorSender(event.sender);
		return downloadUpdate();
	});
	ipcMain.handle(CHANNELS.invoke.updaterInstall, (event) => {
		requireEditorSender(event.sender);
		return installUpdate();
	});
}

function wireEvents(): void {
	autoUpdater.on('checking-for-update', () => {
		setState({ phase: 'checking', error: null });
	});
	autoUpdater.on('update-available', (info: UpdateInfo) => {
		applyReleaseInfo(info);
	});
	autoUpdater.on('update-not-available', () => {
		setState({
			phase: 'up-to-date',
			version: null,
			releaseName: null,
			releaseNotes: null,
			error: null,
			checkedAt: new Date().toISOString()
		});
	});
	autoUpdater.on('download-progress', (progress: ProgressInfo) => {
		const now = Date.now();
		const force = progress.percent >= 100;
		const shouldBroadcast = force || now - lastProgressBroadcast >= 200;
		if (shouldBroadcast) lastProgressBroadcast = now;
		setState(
			{
				phase: 'downloading',
				percent: progress.percent,
				bytesPerSecond: progress.bytesPerSecond,
				transferred: progress.transferred,
				total: progress.total,
				error: null
			},
			shouldBroadcast
		);
	});
	autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
		setState({
			phase: 'downloaded',
			version: info.version,
			releaseName: info.releaseName ?? `v${info.version}`,
			releaseNotes: normalizeReleaseNotes(info),
			percent: 100,
			error: null,
			checkedAt: new Date().toISOString()
		});
	});
	autoUpdater.on('error', (error: Error) => {
		setState({
			phase: 'error',
			error: error.message,
			checkedAt: new Date().toISOString()
		});
	});
}

export function getUpdaterState(): UpdaterState {
	return state;
}

export function initAutoUpdater(): void {
	if (started) return;
	started = true;

	state = createUpdaterState(app.getVersion());
	registerHandlers();

	if (!app.isPackaged) {
		disable('development');
		return;
	}
	if (!supportedPlatform()) {
		disable('unsupported-platform');
		return;
	}

	autoUpdater.autoDownload = false;
	autoUpdater.autoInstallOnAppQuit = true;
	autoUpdater.allowPrerelease = app.getVersion().includes('-');

	wireEvents();
}
