import type { Component } from 'vue';
import type { SandboxPluginApi, SandboxPluginInit } from './protocol.ts';

type VueModule = typeof import('vue');
type PluginDefinitionShape = {
	activate?: (ctx: unknown) => void | Promise<void>;
	deactivate?: (ctx: unknown) => void | Promise<void>;
};
type ContributionRecord = Record<string, unknown>;
type Listener = (payload: unknown) => void | Promise<void>;
type Disposable = { dispose(): void };
type MountedComponent = {
	app: ReturnType<VueModule['createApp']>;
	state: { props: Record<string, unknown> };
};

let init: SandboxPluginInit;
let api: SandboxPluginApi;
let vue: VueModule;
let definition: PluginDefinitionShape;
let context: Record<string, unknown>;
let disposed = false;
let currentLocale = 'en-US';
let projectSummary: SandboxPluginInit['core']['project'] = null;
let settingsCache: Record<string, Record<string, unknown>> = {};
let sequence = 0;

const messages = new Map<string, Record<string, string>>();
const listeners = new Map<string, Set<{ listener: Listener; token: string }>>();
const commandIds = new Set<string>();
const commands = new Map<string, (args?: unknown) => unknown>();
const views: ContributionRecord[] = [];
const componentLoaders = new Map<string, () => Promise<Component>>();
const mounted = new Map<string, MountedComponent>();
const pendingRequests: Promise<unknown>[] = [];

const formatValue = (value: unknown): string => {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
		return String(value);
	}
	try {
		return JSON.stringify(value) ?? Object.prototype.toString.call(value);
	} catch {
		return Object.prototype.toString.call(value);
	}
};

const serialize = (value: unknown): unknown => {
	if (value === null || typeof value !== 'object') return value;
	if (Array.isArray(value)) return value.map(serialize);
	const output: Record<string, unknown> = {};
	for (const [key, entry] of Object.entries(value)) {
		if (typeof entry === 'function') continue;
		output[key] = serialize(entry);
	}
	return output;
};

const translate = (key: string, params?: Record<string, unknown>): string => {
	const exact = messages.get(currentLocale);
	const base = messages.get(currentLocale.split('-')[0]);
	const template = exact?.[key] ?? base?.[key] ?? key;
	if (!params) return template;
	return template.replace(/\{(\w+)\}/g, (match, name: string) => {
		const value = params[name];
		return value === undefined ? match : formatValue(value);
	});
};

const storeComponent = (point: string, id: string, component: unknown): void => {
	const load = async (): Promise<Component> => {
		const loaded =
			typeof component === 'function' ? await (component as () => unknown)() : component;
		const candidate =
			loaded && typeof loaded === 'object' && 'default' in loaded
				? (loaded as { default?: unknown }).default
				: loaded;
		return candidate as Component;
	};
	componentLoaders.set(`${point}:${id}`, load);
};

const register = (point: string, rawContribution: unknown): Disposable => {
	if (!rawContribution || typeof rawContribution !== 'object') {
		throw new Error(`[yami] contribution in "${point}" must be an object`);
	}
	const contribution = rawContribution as ContributionRecord;
	let id = typeof contribution.id === 'string' ? contribution.id : undefined;
	if (point === 'inspector.fields' && typeof contribution.type === 'string') {
		id = contribution.type;
	}
	if (!id && (point === 'statusBar' || point === 'menus')) {
		id = `${init.pluginId}:${point}:${sequence++}`;
	}
	const hasComponent = contribution.component !== undefined;
	const hasRun = typeof contribution.run === 'function';
	const token = `${init.pluginId}:${point}:${sequence++}`;
	if (hasComponent) {
		if (!id) throw new Error(`[yami] component contribution in "${point}" is missing an id`);
		storeComponent(point, id, contribution.component);
	}
	if (hasRun) {
		if (!id) throw new Error(`[yami] command contribution in "${point}" is missing an id`);
		commands.set(`${point}:${id}`, contribution.run as (args?: unknown) => unknown);
		commandIds.add(id);
	}
	if (point === 'views' && id) views.push(contribution);
	const payload = serialize(contribution) as ContributionRecord;
	if (id) payload.id = id;
	pendingRequests.push(
		api.invoke('register', {
			token,
			point,
			contribution: payload,
			hasComponent,
			hasRun,
			componentKey: id
		})
	);
	return {
		dispose: () => {
			if (id) {
				componentLoaders.delete(`${point}:${id}`);
				commands.delete(`${point}:${id}`);
			}
			void api.invoke('unregister', { token }).catch(() => undefined);
		}
	};
};

const addListener = (event: string, listener: Listener): Disposable => {
	const token = `${init.pluginId}:${event}:${sequence++}`;
	let set = listeners.get(event);
	if (!set) {
		set = new Set();
		listeners.set(event, set);
	}
	const entry = { listener, token };
	set.add(entry);
	pendingRequests.push(api.invoke('listen', { event, token }));
	return {
		dispose: () => {
			set?.delete(entry);
			void api.invoke('unlisten', { token }).catch(() => undefined);
		}
	};
};

const createContext = (): Record<string, unknown> => {
	const abort = new AbortController();
	const ctx = {
		plugin: init.plugin,
		signal: abort.signal,
		core: {
			info: init.core.info,
			project: {
				summary: () => projectSummary
			}
		},
		commands: {
			register: (command: unknown) => register('commands', command),
			execute: (id: string, args?: unknown) => api.invoke('executeCommand', { id, args }),
			has: (id: string) => commandIds.has(id)
		},
		views: {
			register: (view: unknown) => register('views', view),
			list: () => [...views]
		},
		inspector: {
			fields: {
				register: (field: unknown) => register('inspector.fields', field)
			},
			sections: {
				register: (section: unknown) => register('inspector.sections', section)
			}
		},
		menus: {
			contribute: (slot: string, item: Record<string, unknown>) =>
				register('menus', { ...item, slot })
		},
		statusBar: {
			contribute: (item: unknown) => register('statusBar', item)
		},
		settings: {
			register: (setting: unknown) => register('settings', setting),
			get: (settingId: string) => settingsCache[settingId] ?? {}
		},
		storage: {
			get: (key: string) => api.invoke('storage.get', { key }),
			set: (key: string, value: unknown) => api.invoke('storage.set', { key, value }),
			delete: (key: string) => api.invoke('storage.delete', { key }),
			keys: () => api.invoke('storage.keys')
		},
		i18n: {
			t: (key: string, params?: Record<string, unknown>) => translate(key, params),
			addMessages: (locale: string, entries: Record<string, string>) => {
				const previous = messages.get(locale);
				messages.set(locale, { ...previous, ...entries });
				pendingRequests.push(api.invoke('i18n.addMessages', { locale, messages: entries }));
				return {
					dispose: () => {
						const current = messages.get(locale);
						if (!current) return;
						for (const [key, value] of Object.entries(entries)) {
							if (current[key] === value) delete current[key];
						}
					}
				};
			}
		},
		ui: {
			notify: (message: string, level = 'info') => {
				void api.invoke('notify', { message, level }).catch(() => undefined);
			}
		},
		log: {
			info: (...args: unknown[]) => {
				void api.invoke('log', { level: 'info', args }).catch(() => undefined);
			},
			warn: (...args: unknown[]) => {
				void api.invoke('log', { level: 'warn', args }).catch(() => undefined);
			},
			error: (...args: unknown[]) => {
				void api.invoke('log', { level: 'error', args }).catch(() => undefined);
			}
		},
		register: (point: string, contribution: unknown) => register(point, contribution),
		on: (event: string, listener: Listener) => addListener(event, listener),
		dispose: () => {
			abort.abort();
			listeners.clear();
			for (const mountedEntry of mounted.values()) {
				mountedEntry.app.unmount();
			}
			mounted.clear();
		},
		get disposed() {
			return disposed;
		}
	};
	return ctx;
};

const mountComponent = async (args: unknown): Promise<void> => {
	const request = args as {
		mountId: string;
		point: string;
		id: string;
		selector: string;
		props?: Record<string, unknown>;
	};
	const loader = componentLoaders.get(`${request.point}:${request.id}`);
	if (!loader)
		throw new Error(`[yami] sandbox component "${request.point}:${request.id}" not found`);
	const element = document.documentElement?.querySelector(request.selector);
	if (!element)
		throw new Error(`[yami] sandbox component mount target not found: ${request.selector}`);
	const component = await loader();
	const state = vue.reactive({ props: { ...request.props } }) as {
		props: Record<string, unknown>;
	};
	const Root = {
		setup() {
			return () =>
				vue.h(component, {
					...state.props,
					'onUpdate:modelValue': (value: unknown) => {
						api.notify({ type: 'component:update', mountId: request.mountId, value });
					}
				});
		}
	};
	const app = vue.createApp(Root);
	app.mount(element);
	mounted.set(request.mountId, { app, state });
};

const handleRequest = async (method: string, rawArgs?: unknown): Promise<unknown> => {
	const args = (rawArgs ?? {}) as Record<string, unknown>;
	switch (method) {
		case 'runCommand': {
			const key = `${String(args.point)}:${String(args.id)}`;
			const run = commands.get(key);
			if (!run) throw new Error(`[yami] sandbox command "${key}" not found`);
			return serialize(await run(args.args));
		}
		case 'deactivate': {
			for (const entry of mounted.values()) entry.app.unmount();
			mounted.clear();
			listeners.clear();
			await definition.deactivate?.(context);
			disposed = true;
			return true;
		}
		case 'dispatchEvent': {
			const event = typeof args.event === 'string' ? args.event : '';
			const entries = listeners.get(event);
			if (entries) {
				for (const entry of entries) {
					try {
						const result = entry.listener(args.payload);
						if (result && typeof (result as Promise<void>).then === 'function') {
							void Promise.resolve(result).catch(() => undefined);
						}
					} catch {
						continue;
					}
				}
			}
			return undefined;
		}
		case 'mountComponent':
			await mountComponent(args);
			return true;
		case 'updateComponent': {
			const mountId = typeof args.mountId === 'string' ? args.mountId : '';
			const entry = mounted.get(mountId);
			if (entry && args.props && typeof args.props === 'object') {
				Object.assign(entry.state.props, args.props);
			}
			return true;
		}
		case 'unmountComponent': {
			const mountId = typeof args.mountId === 'string' ? args.mountId : '';
			const entry = mounted.get(mountId);
			if (entry) {
				entry.app.unmount();
				mounted.delete(mountId);
			}
			return true;
		}
		case 'setSettings': {
			settingsCache = (args.settings as Record<string, Record<string, unknown>>) ?? {};
			return true;
		}
		case 'setProject': {
			projectSummary = (args.summary as SandboxPluginInit['core']['project']) ?? null;
			return true;
		}
		case 'setLocale': {
			if (typeof args.locale === 'string') currentLocale = args.locale;
			return true;
		}
		default:
			throw new Error(`[yami] unknown sandbox request: ${method}`);
	}
};

export async function start(initValue: SandboxPluginInit): Promise<void> {
	init = initValue;
	if (typeof window.yami !== 'undefined' || typeof window.require !== 'undefined') {
		throw new Error('[yami] plugin sandbox realm is not isolated');
	}
	const pluginApi = window.yamiPlugin;
	if (!pluginApi) throw new Error('[yami] sandbox API is unavailable');
	api = pluginApi;
	vue = (await import(/* @vite-ignore */ init.sharedModules.vue)) as VueModule;
	projectSummary = init.core.project;
	settingsCache = init.settings ?? {};
	currentLocale = init.locale || 'en-US';
	const manifestContributes = init.manifest.contributes as
		| { commands?: Array<{ id?: unknown }>; views?: ContributionRecord[] }
		| undefined;
	for (const command of manifestContributes?.commands ?? []) {
		if (typeof command.id === 'string') commandIds.add(command.id);
	}
	for (const view of manifestContributes?.views ?? []) {
		if (view && typeof view === 'object') views.push(view);
	}
	api.setRequestHandler(handleRequest);
	const loaded = await import(/* @vite-ignore */ init.entryUrl);
	const candidate = (loaded as { default?: unknown }).default ?? loaded;
	if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
		throw new Error('[yami] plugin entry must export a plugin definition');
	}
	definition = candidate as PluginDefinitionShape;
	context = createContext();
	await definition.activate?.(context);
	const settle = async (): Promise<void> => {
		if (pendingRequests.length === 0) return;
		await Promise.all(pendingRequests.splice(0));
		await settle();
	};
	await settle();
	api.notify({ type: 'ready' });
}
