import { reactive } from 'vue';
import { YamiIpc } from '@app/services/ipc/bridge';
import { SettingConfig } from '@app/services/project/setting-config';
import { createUpdaterState, type UpdaterState } from '@app/services/ipc/updater-api';

export const updaterState = reactive<UpdaterState>(createUpdaterState());

let initialized = false;
let autoCheckTimer: ReturnType<typeof setTimeout> | null = null;

function apply(next: UpdaterState): void {
	Object.assign(updaterState, next);
}

function fail(error: unknown): void {
	updaterState.phase = 'error';
	updaterState.error = error instanceof Error ? error.message : String(error);
}

export function initializeAutoUpdate(): void {
	if (initialized) return;
	initialized = true;

	YamiIpc.events['on']('updater-state', (...args: unknown[]) => {
		const next = args[0] as UpdaterState | undefined;
		if (next) apply(next);
	});

	void (async () => {
		try {
			apply(await YamiIpc.invoke.updaterGetState());
			if (
				updaterState.phase !== 'disabled' &&
				SettingConfig.config?.update?.checkOnStart !== false
			) {
				autoCheckTimer = setTimeout(() => {
					autoCheckTimer = null;
					void checkForUpdates();
				}, 15000);
			}
		} catch (error: unknown) {
			fail(error);
		}
	})();
}

export async function checkForUpdates(): Promise<void> {
	if (autoCheckTimer) {
		clearTimeout(autoCheckTimer);
		autoCheckTimer = null;
	}
	try {
		apply(await YamiIpc.invoke.updaterCheck());
	} catch (error: unknown) {
		fail(error);
	}
}

export async function downloadUpdate(): Promise<void> {
	try {
		apply(await YamiIpc.invoke.updaterDownload());
	} catch (error: unknown) {
		fail(error);
	}
}

export async function installUpdate(): Promise<void> {
	try {
		apply(await YamiIpc.invoke.updaterInstall());
	} catch (error: unknown) {
		fail(error);
	}
}
