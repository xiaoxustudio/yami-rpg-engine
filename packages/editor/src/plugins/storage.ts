import type { PluginStorageBackend } from '@open-yami/plugin-host';

const STORAGE_PREFIX = 'yami.plugins.v1.';
const ENABLED_KEY = 'yami.plugins.v1.enabled';

function readJson<T>(key: string, fallback: T): T {
	try {
		const raw = window.localStorage.getItem(key);
		if (!raw) return fallback;
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
		return parsed as T;
	} catch {
		return fallback;
	}
}

function writeJson(key: string, value: unknown): void {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// localStorage 不可用或已满：插件状态退化为会话内有效
	}
}

export function createEditorPluginStorage(): PluginStorageBackend {
	return {
		load(pluginId) {
			return readJson<Record<string, unknown> | undefined>(
				STORAGE_PREFIX + pluginId,
				undefined
			);
		},
		save(pluginId, data) {
			writeJson(STORAGE_PREFIX + pluginId, data);
		},
		remove(pluginId) {
			try {
				window.localStorage.removeItem(STORAGE_PREFIX + pluginId);
			} catch {
				// 忽略不可用存储
			}
		}
	};
}

export function readEnabledPreferences(): Record<string, boolean> {
	return readJson<Record<string, boolean>>(ENABLED_KEY, {});
}

export function writeEnabledPreference(pluginId: string, enabled: boolean): void {
	const preferences = readEnabledPreferences();
	if (preferences[pluginId] === enabled) return;
	preferences[pluginId] = enabled;
	writeJson(ENABLED_KEY, preferences);
}

export function removeEnabledPreference(pluginId: string): void {
	const preferences = readEnabledPreferences();
	if (!(pluginId in preferences)) return;
	delete preferences[pluginId];
	writeJson(ENABLED_KEY, preferences);
}
