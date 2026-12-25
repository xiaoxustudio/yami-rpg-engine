/* oxlint-disable eslint/no-await-in-loop -- 插件注册与激活需要保持声明顺序 */
import { PluginHost } from '@yami/plugin-host';
import type { PluginManifest } from '@yami/plugin-sdk';
import { Toast } from '@app/components/toast';
import { getYamiI18n } from '@app/i18n';
import { builtinPluginSources } from './builtin';
import { loadDevPluginSources } from './dev-plugin-sources';
import { discoverInstalledPlugins } from './installed-plugin-sources';
import {
	CORE_HOST_VERSION,
	EDITOR_HOST_VERSION,
	createEditorCoreFacade,
	currentProjectSummary
} from './editor-core-facade';
import {
	createEditorPluginStorage,
	readEnabledPreferences,
	removeEnabledPreference,
	writeEnabledPreference
} from './storage';
import { attachRuntimeBridge } from './runtime-bridge';
import { setHmrSessionProjectPath } from './hmr-session';
import { loadSandboxedPlugin } from './sandbox-host';

const PLUGIN_HOT_EVENT = 'yami:plugin-hot';
const PLUGIN_MANIFEST_EVENT = 'yami:plugin-manifest';

interface PluginHotEventDetail {
	pluginId: string;
	module: unknown;
}

interface PluginManifestEventDetail {
	id: string;
	previousId?: string;
	dir?: string;
	entryUrl: string;
	manifest: PluginManifest;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

const allowedDevPluginDirs = new Set<string>();

function isAllowedDevEntry(dir: unknown, entryUrl: string): boolean {
	if (typeof dir !== 'string' || !allowedDevPluginDirs.has(dir)) return false;
	const prefix = `/@fs/${dir.replace(/\\/g, '/').replace(/^\/+/, '')}/`;
	return entryUrl.startsWith(prefix);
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

async function handleManifestUpdate(detail: PluginManifestEventDetail): Promise<void> {
	try {
		if (!detail.dir || !allowedDevPluginDirs.has(detail.dir)) {
			throw new Error('非法的开发插件目录');
		}
		const host = await ensureEditorPluginHost();
		const entryUrl = detail.entryUrl;
		if (entryUrl && !isAllowedDevEntry(detail.dir, entryUrl)) {
			throw new Error('非法的开发插件入口');
		}
		const load = entryUrl ? () => import(/* @vite-ignore */ entryUrl) : undefined;
		if (detail.previousId && detail.previousId !== detail.id) {
			if (host.has(detail.previousId))
				await host.uninstall(detail.previousId, { force: true });
			await host.addSource({
				manifest: detail.manifest,
				builtin: false,
				source: `dev:${detail.dir ?? entryUrl}`,
				load
			});
		} else {
			await host.updateManifest(detail.id, detail.manifest, { load });
		}
		Toast.show(`[${detail.id}] 插件 manifest 已热更新`, 'success', 3000);
	} catch (error) {
		const message = errorMessage(error);
		Toast.error(`[${detail.id}] manifest 热更新失败：${message}`);
		console.error(`[yami] manifest hot update failed for "${detail.id}"`, error);
	}
}

function onPluginManifestEvent(event: Event): void {
	const detail = (event as CustomEvent<PluginManifestEventDetail | undefined>).detail;
	if (!detail || typeof detail.id !== 'string' || typeof detail.entryUrl !== 'string') return;
	void handleManifestUpdate(detail);
}

const pluginStyleElements = new Map<string, Element>();

function escapeAttribute(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function removePluginStyle(pluginId: string): void {
	const element = pluginStyleElements.get(pluginId);
	if (!element) return;
	pluginStyleElements.delete(pluginId);
	element.remove();
}

function injectPluginStyle(pluginId: string, href: string): void {
	removePluginStyle(pluginId);
	const head = document.head;
	if (!head) return;
	head.insertAdjacentHTML(
		'beforeend',
		`<link rel="stylesheet" data-yami-plugin-style="${escapeAttribute(pluginId)}" href="${escapeAttribute(href)}">`
	);
	const element = head.lastElementChild;
	if (element && element.getAttribute('data-yami-plugin-style') === pluginId) {
		pluginStyleElements.set(pluginId, element);
	}
}

async function registerInstalledSources(
	host: PluginHost,
	devIds: ReadonlySet<string>,
	builtinIds: ReadonlySet<string>
): Promise<void> {
	const discovered = await discoverInstalledPlugins();
	const discoveredIds = new Set(discovered.map((plugin) => plugin.id));
	for (const plugin of host.list()) {
		if (!plugin.source.startsWith('installed:')) continue;
		if (discoveredIds.has(plugin.id)) continue;
		await host.uninstall(plugin.id, { force: true });
		removePluginStyle(plugin.id);
	}
	for (const installed of discovered) {
		if (devIds.has(installed.id) || builtinIds.has(installed.id)) continue;
		const existing = host.get(installed.id);
		if (existing?.source === `installed:${installed.dir}`) continue;
		let wasActive = false;
		if (existing) {
			if (!existing.source.startsWith('installed:')) continue;
			wasActive = existing.state === 'active' || existing.state === 'activating';
			await host.uninstall(installed.id, { force: true });
		}
		try {
			await host.addSource({
				manifest: installed.manifest,
				builtin: false,
				source: `installed:${installed.dir}`,
				load: () => loadSandboxedPlugin(installed)
			});
			if (installed.styleUrl) injectPluginStyle(installed.id, installed.styleUrl);
			const preferences = readEnabledPreferences();
			if (preferences[installed.id] === false) {
				await host.setEnabled(installed.id, false);
			} else if (wasActive) {
				await host.activate(installed.id).catch((error) => {
					console.warn(
						`[yami] failed to reactivate installed plugin "${installed.id}":`,
						error
					);
				});
			}
		} catch (error) {
			console.warn(`[yami] failed to register installed plugin "${installed.id}":`, error);
		}
	}
	await host.fireActivationEvent('onStartup');
}

async function createEditorPluginHost(): Promise<PluginHost> {
	if (import.meta.env.DEV) {
		window.addEventListener(PLUGIN_HOT_EVENT, onPluginHotEvent);
		window.addEventListener(PLUGIN_MANIFEST_EVENT, onPluginManifestEvent);
	}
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
	allowedDevPluginDirs.clear();
	for (const dev of devPlugins) allowedDevPluginDirs.add(dev.dir);
	const devIds = new Set(devPlugins.map((plugin) => plugin.id));
	const builtinIds = new Set(
		builtinPluginSources.map((source) => String((source.manifest as { id?: unknown }).id))
	);
	await registerInstalledSources(host, devIds, builtinIds);
	for (const dev of devPlugins) {
		try {
			const manifest = dev.manifest as PluginManifest;
			const entryUrl = dev.entryUrl;
			await host.addSource({
				manifest,
				builtin: false,
				source: `dev:${dev.dir}`,
				load: entryUrl ? () => import(/* @vite-ignore */ entryUrl) : undefined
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
		if (!change.pluginId) return;
		if (change.type === 'unregistered') {
			removePluginStyle(change.pluginId);
			removeEnabledPreference(change.pluginId);
			return;
		}
		if (change.type !== 'enabled') return;
		const snapshot = host.get(change.pluginId);
		if (snapshot) writeEnabledPreference(snapshot.id, snapshot.enabled);
	});

	await host.fireActivationEvent('onStartup');
	const { installKeybindings } = await import('./keybinding-bridge');
	installKeybindings(host);
	const { attachStatusBarBridge } = await import('./status-bridge');
	attachStatusBarBridge(host);
	const { attachThemeBridge } = await import('./theme-bridge');
	attachThemeBridge(host);
	const { attachIconBridge } = await import('./icon-bridge');
	attachIconBridge(host);
	const { attachInspectorBridge } = await import('./inspector-bridge');
	attachInspectorBridge(host);
	const { attachViewBridge } = await import('./view-bridge');
	attachViewBridge(host);
	attachRuntimeBridge(host);
	window.dispatchEvent(new CustomEvent('yami:plugin-host-ready'));
	return host;
}

export function ensureEditorPluginHost(): Promise<PluginHost> {
	if (!hostPromise) hostPromise = createEditorPluginHost();
	return hostPromise;
}

async function inferProjectTemplate(host: PluginHost): Promise<string | undefined> {
	const { Data } = await import('@app/data/data-object.ts');
	const projectIds = new Set<string>();
	for (const list of [Data.plugins, Data.commands]) {
		if (!Array.isArray(list)) continue;
		for (const item of list) {
			if (item && typeof item === 'object' && typeof item.id === 'string') {
				projectIds.add(item.id);
			}
		}
	}
	if (projectIds.size === 0) return undefined;
	const candidates = new Map<string, number>();
	const pointTemplate = (record: { id: string; pluginId: string }, nestedIds?: string[]) => {
		if (!projectIds.has(record.id) && !(nestedIds ?? []).some((id) => projectIds.has(id)))
			return;
		const template = host.get(record.pluginId)?.template;
		if (!template) return;
		candidates.set(template, (candidates.get(template) ?? 0) + 1);
	};
	for (const point of ['runtime.plugins', 'runtime.commands', 'runtime.scripts'] as const) {
		for (const record of host.registry.list(point)) pointTemplate(record);
	}
	for (const record of host.registry.list('runtime.commandGroups')) {
		const commands = Array.isArray(record.contribution.commands)
			? record.contribution.commands
					.map((command) => command?.id)
					.filter((id): id is string => typeof id === 'string')
			: [];
		pointTemplate(record, commands);
	}
	let selected: string | undefined;
	let best = 0;
	for (const [template, count] of candidates) {
		if (count > best) {
			best = count;
			selected = template;
		}
	}
	return selected;
}

export async function notifyProjectOpened(): Promise<void> {
	const host = await ensureEditorPluginHost();
	const summary = currentProjectSummary();
	const template = summary.template ?? (await inferProjectTemplate(host));
	setHmrSessionProjectPath(summary.path);
	const { setRuntimeTemplate } = await import('./runtime-bridge');
	setRuntimeTemplate(template);
	host.emit('project:opened', {
		name: summary.name,
		path: summary.path,
		template
	});
	if (template) {
		void host.fireActivationEvent(`onTemplate:${template}`);
	}
}

export async function notifyProjectSaved(): Promise<void> {
	if (!hostPromise) return;
	const host = await hostPromise.catch(() => null);
	if (!host) return;
	const summary = currentProjectSummary();
	host.emit('project:saved', { name: summary.name, path: summary.path });
}

export async function notifyProjectClosed(): Promise<void> {
	setHmrSessionProjectPath(null);
	const { setRuntimeTemplate } = await import('./runtime-bridge');
	setRuntimeTemplate('');
	if (!hostPromise) return;
	const host = await hostPromise.catch(() => null);
	if (!host) return;
	host.emit('project:closed', {});
}

export async function refreshInstalledPlugins(): Promise<void> {
	const host = await ensureEditorPluginHost();
	let devPlugins: Awaited<ReturnType<typeof loadDevPluginSources>> = [];
	try {
		devPlugins = await loadDevPluginSources();
	} catch (error) {
		console.warn('[yami] dev plugin sources unavailable:', error);
	}
	allowedDevPluginDirs.clear();
	for (const dev of devPlugins) allowedDevPluginDirs.add(dev.dir);
	const devIds = new Set(devPlugins.map((plugin) => plugin.id));
	const builtinIds = new Set(
		builtinPluginSources.map((source) => String((source.manifest as { id?: unknown }).id))
	);
	await registerInstalledSources(host, devIds, builtinIds);
}
