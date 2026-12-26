import type { Disposable, PluginContext, PluginDefinition } from '@open-yami/plugin-sdk';
import { getYamiI18n } from '@app/i18n';
import type { InstalledPluginSource } from './installed-plugin-sources.ts';
import { createSandboxComponentMarker } from './sandbox/marker.ts';
import type { SandboxHostApi, SandboxPluginInit } from './sandbox/protocol.ts';

interface RegistrationArgs {
	token: string;
	point: string;
	contribution: Record<string, unknown>;
	hasComponent: boolean;
	hasRun: boolean;
	componentKey?: string;
}

type ComponentUpdateHandler = (value: unknown) => void;

const instances = new Map<string, SandboxedPlugin>();
const componentUpdateHandlers = new Map<string, ComponentUpdateHandler>();
let hostBridgeReady = false;

function hostBridge(): SandboxHostApi {
	const bridge = window.yamiPluginSandbox;
	if (!bridge) throw new Error('[yami] plugin sandbox bridge is unavailable');
	return bridge;
}

function ensureHostBridge(): void {
	if (hostBridgeReady) return;
	hostBridgeReady = true;
	const bridge = hostBridge();
	bridge.setHostHandler(async (pluginId, method, args) => {
		const instance = instances.get(pluginId);
		if (!instance) throw new Error(`[yami] sandbox plugin "${pluginId}" is not active`);
		return await instance.handleHostRequest(method, args);
	});
	bridge.setNotificationHandler((_pluginId, message) => {
		const data = message as {
			type?: string;
			mountId?: string;
			value?: unknown;
			error?: string;
		};
		if (data.type === 'component:update' && typeof data.mountId === 'string') {
			componentUpdateHandlers.get(data.mountId)?.(data.value);
			return;
		}
		if (data.type === 'fatal') {
			console.error(`[yami] plugin sandbox error: ${data.error ?? 'unknown error'}`);
		}
	});
}

const SHARED_MODULE_FILES: Record<string, string> = {
	vue: 'vue',
	pinia: 'pinia',
	'vue-i18n': 'vue-i18n',
	'plugin-sdk': 'plugin-sdk',
	'plugin-sdk-vue': 'plugin-sdk-vue',
	'plugin-host': 'plugin-host',
	'ui-kit': 'ui-kit'
};

function sharedModuleUrls(): Record<string, string> {
	const dev = import.meta.env.DEV;
	const origin = window.location.origin;
	const result: Record<string, string> = {};
	for (const [name, file] of Object.entries(SHARED_MODULE_FILES)) {
		result[name] = dev
			? `${origin}/src/plugins/shared/${file}.ts`
			: `yami-app://app/assets/shared/${file}.js`;
	}
	return result;
}

function runtimeUrl(): string {
	return import.meta.env.DEV
		? `${window.location.origin}/src/plugins/sandbox/runtime.ts`
		: 'yami-app://app/assets/sandbox-runtime.js';
}

function initialSettings(
	ctx: PluginContext,
	manifest: InstalledPluginSource['manifest']
): Record<string, Record<string, unknown>> {
	const result: Record<string, Record<string, unknown>> = {};
	const contributes = manifest.contributes as { settings?: Array<{ id?: unknown }> } | undefined;
	for (const setting of contributes?.settings ?? []) {
		if (typeof setting.id !== 'string') continue;
		try {
			result[setting.id] = ctx.settings.get(setting.id) as Record<string, unknown>;
		} catch {
			result[setting.id] = {};
		}
	}
	return result;
}

class SandboxedPlugin {
	private readonly pluginId: string;
	private readonly disposables = new Map<string, Disposable>();
	private readonly listenerDisposables = new Map<string, Disposable>();
	private readonly settingIds = new Set<string>();
	private stopped = false;

	constructor(
		private readonly installed: InstalledPluginSource,
		private readonly ctx: PluginContext
	) {
		this.pluginId = installed.id;
	}

	async start(): Promise<void> {
		ensureHostBridge();
		const bridge = hostBridge();
		instances.set(this.pluginId, this);
		this.ctx.on('project:opened', () => {
			void this.syncProject();
		});
		this.ctx.on('project:closed', () => {
			void this.syncProject();
		});
		this.ctx.on('project:saved', () => {
			void this.syncProject();
		});
		this.ctx.on('settings:changed', () => {
			void this.syncSettings();
		});
		const init: SandboxPluginInit = {
			pluginId: this.pluginId,
			entryUrl: this.installed.entryUrl ?? '',
			runtimeUrl: runtimeUrl(),
			styleUrl: this.installed.styleUrl,
			sharedModules: sharedModuleUrls(),
			plugin: this.ctx.plugin,
			core: {
				info: this.ctx.core.info,
				project: this.ctx.core.project.summary()
			},
			settings: initialSettings(this.ctx, this.installed.manifest),
			locale: getYamiI18n().global.locale.value || 'zh-CN',
			manifest: this.installed.manifest as unknown as Record<string, unknown>
		};
		for (const settingId of Object.keys(init.settings)) this.settingIds.add(settingId);
		try {
			await bridge.createPlugin(init);
		} catch (error) {
			instances.delete(this.pluginId);
			throw error;
		}
		await this.syncSettings();
	}

	async stop(): Promise<void> {
		if (this.stopped) return;
		this.stopped = true;
		const bridge = hostBridge();
		try {
			await bridge.callPlugin(this.pluginId, 'deactivate');
		} catch (error) {
			void error;
		}
		bridge.destroyPlugin(this.pluginId);
		instances.delete(this.pluginId);
		for (const disposable of this.disposables.values()) disposable.dispose();
		for (const disposable of this.listenerDisposables.values()) disposable.dispose();
		this.disposables.clear();
		this.listenerDisposables.clear();
	}

	private async call(method: string, args?: unknown): Promise<unknown> {
		return await hostBridge().callPlugin(this.pluginId, method, args);
	}

	private async syncProject(): Promise<void> {
		try {
			await this.call('setProject', { summary: this.ctx.core.project.summary() });
		} catch {
			return;
		}
	}

	private async syncSettings(): Promise<void> {
		const settings: Record<string, Record<string, unknown>> = {};
		for (const settingId of this.settingIds) {
			try {
				settings[settingId] = this.ctx.settings.get(settingId) as Record<string, unknown>;
			} catch {
				settings[settingId] = {};
			}
		}
		try {
			await this.call('setSettings', { settings });
		} catch {
			return;
		}
	}

	async handleHostRequest(method: string, rawArgs?: unknown): Promise<unknown> {
		const args = (rawArgs ?? {}) as Record<string, unknown>;
		switch (method) {
			case 'register':
				return this.registerContribution(args as unknown as RegistrationArgs);
			case 'unregister': {
				const disposable = this.disposables.get(String(args.token));
				if (disposable) {
					disposable.dispose();
					this.disposables.delete(String(args.token));
				}
				return true;
			}
			case 'listen': {
				const event = String(args.event);
				const token = String(args.token);
				const disposable = this.ctx.on(event, (payload) => {
					void this.call('dispatchEvent', { event, payload });
				});
				this.listenerDisposables.set(token, disposable);
				return true;
			}
			case 'unlisten': {
				const disposable = this.listenerDisposables.get(String(args.token));
				if (disposable) {
					disposable.dispose();
					this.listenerDisposables.delete(String(args.token));
				}
				return true;
			}
			case 'executeCommand': {
				const result = await this.ctx.commands.execute(String(args.id), args.args);
				if (result === undefined) return undefined;
				try {
					return JSON.parse(JSON.stringify(result));
				} catch {
					return '[unserializable]';
				}
			}
			case 'storage.get':
				return await this.ctx.storage.get(String(args.key));
			case 'storage.set':
				return await this.ctx.storage.set(String(args.key), args.value);
			case 'storage.delete':
				return await this.ctx.storage.delete(String(args.key));
			case 'storage.keys':
				return await this.ctx.storage.keys();
			case 'notify':
				this.ctx.ui.notify(
					String(args.message),
					args.level as 'info' | 'success' | 'warning' | 'error' | undefined
				);
				return true;
			case 'log': {
				const level = args.level === 'warn' || args.level === 'error' ? args.level : 'info';
				const values = Array.isArray(args.args) ? args.args : [];
				this.ctx.log[level](...values);
				return true;
			}
			case 'i18n.addMessages':
				this.ctx.i18n.addMessages(
					String(args.locale),
					(args.messages as Record<string, string>) ?? {}
				);
				return true;
			default:
				throw new Error(`[yami] unknown sandbox host request: ${method}`);
		}
	}

	private registerContribution(args: RegistrationArgs): boolean {
		const contribution = { ...args.contribution };
		const point = args.point;
		if (args.hasRun) {
			contribution.run = (runArgs?: unknown) =>
				this.call('runCommand', {
					point,
					id: String(contribution.id),
					args: runArgs
				});
		}
		if (args.hasComponent) {
			contribution.component = createSandboxComponentMarker(
				this.pluginId,
				point,
				String(args.componentKey)
			);
		}
		const disposable = this.ctx.register(point as never, contribution as never);
		this.disposables.set(args.token, disposable);
		if (point === 'settings' && typeof contribution.id === 'string') {
			this.settingIds.add(contribution.id);
			void this.syncSettings();
		}
		return true;
	}
}

export function loadSandboxedPlugin(
	installed: InstalledPluginSource
): Promise<{ default: PluginDefinition }> {
	if (!installed.entryUrl) return Promise.resolve({ default: {} });
	return Promise.resolve({
		default: createSandboxedPluginDefinition(installed)
	});
}

export function createSandboxedPluginDefinition(
	installed: InstalledPluginSource
): PluginDefinition {
	let sandbox: SandboxedPlugin | null = null;
	return {
		async activate(ctx) {
			sandbox = new SandboxedPlugin(installed, ctx);
			await sandbox.start();
		},
		async deactivate() {
			await sandbox?.stop();
			sandbox = null;
		}
	};
}

export interface SandboxMountOptions {
	pluginId: string;
	point: string;
	id: string;
	mountId: string;
	props?: Record<string, unknown>;
	onUpdate?: ComponentUpdateHandler;
}

export async function mountSandboxComponent(options: SandboxMountOptions): Promise<string> {
	ensureHostBridge();
	const mountId = options.mountId;
	if (options.onUpdate) componentUpdateHandlers.set(mountId, options.onUpdate);
	try {
		await hostBridge().callPlugin(options.pluginId, 'mountComponent', {
			mountId,
			point: options.point,
			id: options.id,
			selector: `[data-yami-sandbox-mount="${mountId}"]`,
			props: options.props ?? {}
		});
	} catch (error) {
		componentUpdateHandlers.delete(mountId);
		throw error;
	}
	return mountId;
}

export function updateSandboxComponentProps(mountId: string, props: Record<string, unknown>): void {
	if (!hostBridgeReady) return;
	void hostBridge()
		.callPlugin(mountId.split(':')[0] ?? '', 'updateComponent', { mountId, props })
		.catch(() => undefined);
}

export function unmountSandboxComponent(mountId: string): void {
	componentUpdateHandlers.delete(mountId);
	if (!hostBridgeReady) return;
	void hostBridge()
		.callPlugin(mountId.split(':')[0] ?? '', 'unmountComponent', { mountId })
		.catch(() => undefined);
}
