import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHANNELS } from '../../src/services/ipc/channels.ts';

const handlers = new Map<string, (...args: unknown[]) => unknown>();
const updaterEvents = new Map<string, (...args: unknown[]) => void>();
const checkForUpdates = vi.fn(async () => undefined);
const downloadUpdate = vi.fn(async () => []);
const quitAndInstall = vi.fn();
const getWindows = vi.fn(() => []);

const appState = { isPackaged: true, version: '1.0.18' };

vi.mock('electron', () => ({
	app: {
		get isPackaged() {
			return appState.isPackaged;
		},
		getVersion: () => appState.version
	},
	BrowserWindow: {
		getAllWindows: () => getWindows()
	},
	ipcMain: {
		handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
			handlers.set(channel, handler);
		}
	}
}));

vi.mock('electron-updater', () => ({
	autoUpdater: {
		autoDownload: true,
		autoInstallOnAppQuit: true,
		allowPrerelease: false,
		checkForUpdates: () => checkForUpdates(),
		downloadUpdate: () => downloadUpdate(),
		quitAndInstall: () => quitAndInstall(),
		on: (name: string, handler: (...args: unknown[]) => void) => {
			updaterEvents.set(name, handler);
		}
	}
}));

vi.mock('../ipc-security.ts', () => ({
	requireEditorSender: vi.fn()
}));

function withPlatform<T>(platform: NodeJS.Platform, run: () => Promise<T> | T): Promise<T> {
	const descriptor = Object.getOwnPropertyDescriptor(process, 'platform');
	Object.defineProperty(process, 'platform', { value: platform, configurable: true });
	return Promise.resolve(run()).finally(() => {
		if (descriptor) Object.defineProperty(process, 'platform', descriptor);
	});
}

async function loadUpdater() {
	vi.resetModules();
	handlers.clear();
	updaterEvents.clear();
	return import('../updater');
}

const invoke = async (channel: string) => {
	const handler = handlers.get(channel);
	if (!handler) throw new Error(`missing handler: ${channel}`);
	return handler({ sender: {} });
};

describe('自动更新（main/updater.ts）', () => {
	beforeEach(() => {
		checkForUpdates.mockClear();
		downloadUpdate.mockClear();
		quitAndInstall.mockClear();
		getWindows.mockClear();
		appState.isPackaged = true;
		appState.version = '1.0.18';
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('未打包时进入 disabled，检查接口不触发 electron-updater', async () => {
		appState.isPackaged = false;
		const { initAutoUpdater, getUpdaterState } = await loadUpdater();
		await withPlatform('win32', () => {
			initAutoUpdater();
		});
		expect(getUpdaterState()).toMatchObject({
			phase: 'disabled',
			disabledReason: 'development'
		});
		await invoke(CHANNELS.invoke.updaterCheck);
		expect(checkForUpdates).not.toHaveBeenCalled();
	});

	it('非 Windows / Linux 平台进入 disabled', async () => {
		const { initAutoUpdater, getUpdaterState } = await loadUpdater();
		await withPlatform('darwin', () => {
			initAutoUpdater();
		});
		expect(getUpdaterState()).toMatchObject({
			phase: 'disabled',
			disabledReason: 'unsupported-platform'
		});
	});

	it('Linux 打包环境可检查更新，且只注册一次 IPC', async () => {
		const { initAutoUpdater } = await loadUpdater();
		await withPlatform('linux', () => {
			initAutoUpdater();
			initAutoUpdater();
		});
		expect(handlers.size).toBe(4);
		await invoke(CHANNELS.invoke.updaterCheck);
		expect(checkForUpdates).toHaveBeenCalledTimes(1);
	});

	it('检查 → 可用 → 下载 → 下载完成 → 安装 的状态流', async () => {
		const { initAutoUpdater, getUpdaterState } = await loadUpdater();
		await withPlatform('win32', async () => {
			initAutoUpdater();
			expect(getUpdaterState().phase).toBe('idle');

			updaterEvents.get('update-available')?.({
				version: '1.0.19',
				releaseName: 'v1.0.19',
				releaseNotes: 'fix things'
			});
			expect(getUpdaterState()).toMatchObject({
				phase: 'available',
				version: '1.0.19',
				releaseNotes: 'fix things'
			});

			await invoke(CHANNELS.invoke.updaterDownload);
			expect(downloadUpdate).toHaveBeenCalledTimes(1);

			updaterEvents.get('download-progress')?.({
				percent: 42,
				bytesPerSecond: 1024,
				transferred: 42,
				total: 100
			});
			expect(getUpdaterState()).toMatchObject({ phase: 'downloading', percent: 42 });

			updaterEvents.get('update-downloaded')?.({ version: '1.0.19' });
			expect(getUpdaterState().phase).toBe('downloaded');

			await invoke(CHANNELS.invoke.updaterInstall);
			expect(quitAndInstall).toHaveBeenCalledTimes(1);
		});
	});

	it('更新错误写入 state，不向上抛', async () => {
		const { initAutoUpdater, getUpdaterState } = await loadUpdater();
		await withPlatform('win32', async () => {
			initAutoUpdater();
			updaterEvents.get('error')?.(new Error('network down'));
		});
		expect(getUpdaterState()).toMatchObject({ phase: 'error', error: 'network down' });
	});

	it('检查请求失败时落到 error 状态', async () => {
		checkForUpdates.mockRejectedValueOnce(new Error('boom'));
		const { initAutoUpdater, getUpdaterState } = await loadUpdater();
		await withPlatform('win32', async () => {
			initAutoUpdater();
			await invoke(CHANNELS.invoke.updaterCheck);
		});
		expect(getUpdaterState()).toMatchObject({ phase: 'error', error: 'boom' });
	});
});
