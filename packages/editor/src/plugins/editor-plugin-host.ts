/* oxlint-disable eslint/no-await-in-loop -- 插件注册与激活需要保持声明顺序 */
import { PluginHost } from '@yami/plugin-host';
import type { PluginManifest } from '@yami/plugin-sdk';
import { Toast } from '@app/components/toast';
import { getYamiI18n } from '@app/i18n';
import { builtinPluginSources } from './builtin';
import { loadDevPluginSources } from './dev-plugin-sources';
import {
	CORE_HOST_VERSION,
	EDITOR_HOST_VERSION,
	createEditorCoreFacade,
	currentProjectSummary
} from './editor-core-facade';
import {
	createEditorPluginStorage,
	readEnabledPreferences,
	writeEnabledPreference
} from './storage';

const PLUGIN_HOT_EVENT = 'yami:plugin-hot';

interface PluginHotEventDetail {
	pluginId: string;
	module: unknown;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

let hostPromise: Promise<PluginHost> | null = null;

async function handleHotReload(pluginId: string, module: unknown): Promise<void> {
	try {
		const host = await ensureEditorPluginHost();
		await host.hotReload(pluginId, module);
	} catch (error) {
		const message = errorMessage(error);
		Toast.error(`[${pluginId}] 热重载失败：${message}`);
		console.error(`[yami] hot reload failed for "${pluginId}"`, error);
	}
}

function onPluginHotEvent(event: Event): void {
	const detail = (event as CustomEvent<PluginHotEventDetail | undefined>).detail;
	if (!detail || typeof detail.pluginId !== 'string') return;
	void handleHotReload(detail.pluginId, detail.module);
}

async function createEditorPluginHost(): Promise<PluginHost> {
	window.addEventListener(PLUGIN_HOT_EVENT, onPluginHotEvent);
	const host = new PluginHost({
		editorVersion: EDITOR_HOST_VERSION,
		coreVersion: CORE_HOST_VERSION,
		createCore: createEditorCoreFacade,
		storage: createEditorPluginStorage(),
		getLocale: () => getYamiI18n().global.locale.value || 'zh-CN',
		notify: (_pluginId, message, level) => {
			Toast.show(message, level === 'warning' ? 'info' : level, 4000);
		},
		log: (level, message, error) => {
			if (level === 'error') console.error(message, error ?? '');
			else if (level === 'warn') console.warn(message, error ?? '');
		}
	});

	for (const source of builtinPluginSources) {
		await host.addSource(source);
	}

	let devPlugins: Awaited<ReturnType<typeof loadDevPluginSources>> = [];
	try {
		devPlugins = await loadDevPluginSources();
	} catch (error) {
		console.warn('[yami] dev plugin sources unavailable:', error);
	}
	for (const dev of devPlugins) {
		try {
			const manifest = dev.manifest as PluginManifest;
			const entryUrl = dev.entryUrl;
			await host.addSource({
				manifest,
				builtin: false,
				source: `dev:${dev.dir}`,
				load: () => import(/* @vite-ignore */ entryUrl)
			});
		} catch (error) {
			console.warn(`[yami] failed to register dev plugin "${dev.id}":`, error);
		}
	}

	const preferences = readEnabledPreferences();
	for (const plugin of host.list()) {
		if (preferences[plugin.id] === false) await host.setEnabled(plugin.id, false);
	}

	host.subscribe((change) => {
		if (change.type !== 'enabled' || !change.pluginId) return;
		const snapshot = host.get(change.pluginId);
		if (snapshot) writeEnabledPreference(snapshot.id, snapshot.enabled);
	});

	await host.fireActivationEvent('onStartup');
	return host;
}

export function ensureEditorPluginHost(): Promise<PluginHost> {
	if (!hostPromise) hostPromise = createEditorPluginHost();
	return hostPromise;
}

export async function notifyProjectOpened(): Promise<void> {
	const host = await ensureEditorPluginHost();
	const summary = currentProjectSummary();
	host.emit('project:opened', { name: summary.name, path: summary.path });
}

export async function notifyProjectSaved(): Promise<void> {
	if (!hostPromise) return;
	const host = await hostPromise.catch(() => null);
	if (!host) return;
	const summary = currentProjectSummary();
	host.emit('project:saved', { name: summary.name, path: summary.path });
}

export async function notifyProjectClosed(): Promise<void> {
	if (!hostPromise) return;
	const host = await hostPromise.catch(() => null);
	if (!host) return;
	host.emit('project:closed', {});
}
