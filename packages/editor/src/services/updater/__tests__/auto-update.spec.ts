import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdaterState } from '@app/services/ipc/updater-api';

const mocks = vi.hoisted(() => {
	const state = { currentVersion: '1.0.18' };
	return {
		state,
		updaterGetState: vi.fn(async () => ({
			...state,
			phase: 'idle',
			version: null,
			releaseName: null,
			releaseNotes: null,
			percent: 0,
			bytesPerSecond: 0,
			transferred: 0,
			total: 0,
			error: null,
			disabledReason: null,
			checkedAt: null
		})),
		updaterCheck: vi.fn(async () => ({
			...state,
			phase: 'checking',
			version: null,
			releaseName: null,
			releaseNotes: null,
			percent: 0,
			bytesPerSecond: 0,
			transferred: 0,
			total: 0,
			error: null,
			disabledReason: null,
			checkedAt: null
		})),
		updaterDownload: vi.fn(),
		updaterInstall: vi.fn(),
		eventsOn: vi.fn(),
		config: { update: { checkOnStart: true } }
	};
});

vi.mock('@app/services/ipc/bridge', () => ({
	YamiIpc: {
		invoke: {
			updaterGetState: mocks.updaterGetState,
			updaterCheck: mocks.updaterCheck,
			updaterDownload: mocks.updaterDownload,
			updaterInstall: mocks.updaterInstall
		},
		events: { on: mocks.eventsOn }
	}
}));

vi.mock('@app/services/project/setting-config', () => ({
	SettingConfig: {
		get config() {
			return mocks.config;
		}
	}
}));

async function loadClient() {
	vi.resetModules();
	mocks.eventsOn.mockClear();
	mocks.updaterGetState.mockClear();
	mocks.updaterCheck.mockClear();
	mocks.updaterDownload.mockClear();
	mocks.updaterInstall.mockClear();
	return import('../auto-update');
}

describe('渲染进程自动更新客户端（services/updater/auto-update.ts）', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		mocks.config = { update: { checkOnStart: true } };
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('初始化订阅主进程状态并读取当前状态', async () => {
		const { initializeAutoUpdate, updaterState } = await loadClient();
		initializeAutoUpdate();
		expect(mocks.eventsOn).toHaveBeenCalledWith('updater-state', expect.any(Function));
		await Promise.resolve();
		expect(mocks.updaterGetState).toHaveBeenCalledTimes(1);
		expect(updaterState.phase).toBe('idle');
	});

	it('checkOnStart 为 true 时 15s 后自动检查，且只初始化一次', async () => {
		const { initializeAutoUpdate } = await loadClient();
		initializeAutoUpdate();
		initializeAutoUpdate();
		await Promise.resolve();
		vi.advanceTimersByTime(15000);
		await Promise.resolve();
		expect(mocks.updaterCheck).toHaveBeenCalledTimes(1);
		expect(mocks.eventsOn).toHaveBeenCalledTimes(1);
	});

	it('checkOnStart 为 false 时不自动检查', async () => {
		mocks.config = { update: { checkOnStart: false } };
		const { initializeAutoUpdate } = await loadClient();
		initializeAutoUpdate();
		await Promise.resolve();
		vi.advanceTimersByTime(60000);
		expect(mocks.updaterCheck).not.toHaveBeenCalled();
	});

	it('手动检查 / 下载 / 安装都转发到主进程', async () => {
		const { checkForUpdates, downloadUpdate, installUpdate } = await loadClient();
		await checkForUpdates();
		expect(mocks.updaterCheck).toHaveBeenCalledTimes(1);
		await downloadUpdate();
		expect(mocks.updaterDownload).toHaveBeenCalledTimes(1);
		await installUpdate();
		expect(mocks.updaterInstall).toHaveBeenCalledTimes(1);
	});

	it('默认状态包含完整字段，便于窗口直接渲染', () => {
		expect(createUpdaterState('1.0.18')).toMatchObject({
			phase: 'idle',
			currentVersion: '1.0.18',
			percent: 0,
			error: null
		});
	});
});
