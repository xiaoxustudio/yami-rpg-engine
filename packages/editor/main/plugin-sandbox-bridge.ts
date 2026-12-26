import { contextBridge, webFrame } from 'electron';
import type { SandboxHostApi, SandboxPluginInit } from '../src/plugins/sandbox/protocol.ts';

type HostHandler = (pluginId: string, method: string, args?: unknown) => unknown;
type NotificationHandler = (pluginId: string, message: unknown) => void;

interface PluginWorld {
	worldId: number;
	port: MessagePort;
	pending: Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>;
	requestId: number;
	ready: { resolve: () => void; reject: (error: Error) => void } | null;
}

let hostHandler: HostHandler | null = null;
let notificationHandler: NotificationHandler | null = null;
let nextWorldId = 1001;
const worlds = new Map<string, PluginWorld>();

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function bootstrapCode(): string {
	return `(() => {
		const handler = (event) => {
			if (!event.data || event.data.type !== 'yami-sandbox-init' || !event.ports || event.ports.length !== 1) return;
			window.removeEventListener('message', handler);
			const port = event.ports[0];
			const init = event.data.init;
			let requestHandler = null;
			const pending = new Map();
			let sequence = 0;
			port.onmessage = (message) => {
				const data = message.data;
				if (!data || typeof data !== 'object') return;
				if (data.type === 'response') {
					const waiter = pending.get(data.id);
					if (!waiter) return;
					pending.delete(data.id);
					if (data.error) waiter.reject(new Error(data.error));
					else waiter.resolve(data.result);
					return;
				}
				if (data.type === 'request') {
					Promise.resolve(requestHandler ? requestHandler(data.method, data.args) : Promise.reject(new Error('no request handler')))
						.then((result) => port.postMessage({ type: 'response', id: data.id, result }))
						.catch((error) => port.postMessage({ type: 'response', id: data.id, error: String((error && error.message) || error) }));
				}
			};
			const api = {
				invoke(method, args) {
					const id = ++sequence;
					return new Promise((resolve, reject) => {
						pending.set(id, { resolve, reject });
						port.postMessage({ type: 'request', id, method, args });
					});
				},
				setRequestHandler(handler) {
					requestHandler = handler;
				},
				notify(message) {
					port.postMessage({ type: 'notify', message });
				}
			};
			window.yamiPlugin = api;
			import(init.runtimeUrl)
				.then((module) => module.start(init))
				.catch((error) => {
					api.notify({ type: 'fatal', error: String((error && error.stack) || error) });
				});
		};
		window.addEventListener('message', handler);
	})();`;
}

async function createPluginWorld(init: SandboxPluginInit): Promise<void> {
	const existing = worlds.get(init.pluginId);
	if (existing) {
		existing.port.close();
		worlds.delete(init.pluginId);
	}
	const worldId = nextWorldId++;
	const channel = new MessageChannel();
	const entry: PluginWorld = {
		worldId,
		port: channel.port1,
		pending: new Map(),
		requestId: 0,
		ready: null
	};
	worlds.set(init.pluginId, entry);
	const ready = new Promise<void>((resolve, reject) => {
		entry.ready = { resolve, reject };
	});
	channel.port1.onmessage = (event) => {
		const message = event.data as {
			type?: string;
			id?: number;
			method?: string;
			args?: unknown;
			result?: unknown;
			error?: string;
			message?: unknown;
		};
		if (message.type === 'response') {
			const waiter = entry.pending.get(Number(message.id));
			if (!waiter) return;
			entry.pending.delete(Number(message.id));
			if (message.error) waiter.reject(new Error(message.error));
			else waiter.resolve(message.result);
			return;
		}
		if (message.type === 'request') {
			const id = Number(message.id);
			Promise.resolve(
				hostHandler
					? hostHandler(init.pluginId, String(message.method), message.args)
					: Promise.reject(new Error('sandbox host handler is unavailable'))
			)
				.then((result) => {
					channel.port1.postMessage({ type: 'response', id, result });
				})
				.catch((error) => {
					channel.port1.postMessage({
						type: 'response',
						id,
						error: errorMessage(error)
					});
				});
			return;
		}
		if (message.type === 'notify') {
			const data = message.message as { type?: string; error?: string } | undefined;
			if (data?.type === 'ready') {
				entry.ready?.resolve();
				entry.ready = null;
				return;
			}
			if (data?.type === 'fatal') {
				entry.ready?.reject(new Error(data.error ?? 'plugin sandbox failed'));
				entry.ready = null;
			}
			notificationHandler?.(init.pluginId, data);
		}
	};
	await webFrame.executeJavaScriptInIsolatedWorld(worldId, [{ code: bootstrapCode() }]);
	window.postMessage({ type: 'yami-sandbox-init', init }, '*', [channel.port2]);
	await ready;
}

export function installPluginSandboxBridge(): void {
	const api: SandboxHostApi = {
		setHostHandler: (handler) => {
			hostHandler = handler;
		},
		setNotificationHandler: (handler) => {
			notificationHandler = handler;
		},
		createPlugin: (init) => createPluginWorld(init),
		callPlugin: async (pluginId, method, args) => {
			const world = worlds.get(pluginId);
			if (!world) throw new Error(`[yami] sandbox plugin "${pluginId}" is not ready`);
			const id = ++world.requestId;
			return await new Promise<unknown>((resolve, reject) => {
				world.pending.set(id, { resolve, reject });
				world.port.postMessage({ type: 'request', id, method, args });
			});
		},
		destroyPlugin: (pluginId) => {
			const world = worlds.get(pluginId);
			if (!world) return;
			world.port.close();
			worlds.delete(pluginId);
		}
	};
	if (process.contextIsolated) {
		contextBridge.exposeInMainWorld('yamiPluginSandbox', api);
	} else {
		window.yamiPluginSandbox = api;
	}
}
