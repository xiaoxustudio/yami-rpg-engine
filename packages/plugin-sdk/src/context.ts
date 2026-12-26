import type { Disposable } from './disposable.js';
import type { PluginPermission } from './permissions.js';
import type { PluginKind } from './version.js';
import type { CoreFacade } from './core.js';
import type {
	CommandContribution,
	InspectorField,
	InspectorSectionContribution,
	MenuContribution,
	SettingsContribution,
	StatusBarContribution,
	ViewContribution
} from './contributions.js';
import type { ContributionOf, ExtensionPointId } from './extension-points.js';

export interface CommandApi {
	register(command: CommandContribution): Disposable;
	execute(id: string, args?: unknown): Promise<unknown>;
	has(id: string): boolean;
}

export interface ViewsApi {
	register(view: ViewContribution): Disposable;
	list(): readonly ViewContribution[];
}

export interface InspectorApi {
	fields: {
		register(field: InspectorField): Disposable;
	};
	sections: {
		register(section: InspectorSectionContribution): Disposable;
	};
}

export interface MenusApi {
	contribute(slot: string, item: Omit<MenuContribution, 'slot'> & { slot?: string }): Disposable;
}

export interface StatusBarApi {
	contribute(item: StatusBarContribution): Disposable;
}

export interface SettingsApi {
	register(setting: SettingsContribution): Disposable;
	get<T = Record<string, unknown>>(settingId: string): T;
}

export interface PluginStorage {
	get<T = unknown>(key: string): Promise<T | undefined>;
	set(key: string, value: unknown): Promise<void>;
	delete(key: string): Promise<void>;
	keys(): Promise<string[]>;
}

export interface PluginI18n {
	t(key: string, params?: Record<string, unknown>): string;
	addMessages(locale: string, messages: Record<string, string>): Disposable;
}

export interface PluginUi {
	notify(message: string, level?: 'info' | 'success' | 'warning' | 'error'): void;
}

export interface PluginLogger {
	info(...args: unknown[]): void;
	warn(...args: unknown[]): void;
	error(...args: unknown[]): void;
}

export interface PluginInfo {
	readonly id: string;
	readonly kind: PluginKind;
	readonly template?: string;
	readonly version: string;
	readonly displayName: string;
	readonly description?: string;
	readonly builtin: boolean;
	readonly source: string;
	readonly permissions: readonly PluginPermission[];
}

export interface PluginEventMap {
	'project:opened': { name: string; path: string; template?: string };
	'project:closed': Record<string, never>;
	'project:saved': { name: string; path: string };
	'command:executed': { commandId: string; pluginId: string };
	'settings:changed': { settingId: string; key: string; value: unknown };
	[event: string]: unknown;
}

export interface PluginContext {
	readonly plugin: PluginInfo;
	readonly signal: AbortSignal;
	readonly core: CoreFacade;
	readonly commands: CommandApi;
	readonly views: ViewsApi;
	readonly inspector: InspectorApi;
	readonly menus: MenusApi;
	readonly statusBar: StatusBarApi;
	readonly settings: SettingsApi;
	readonly storage: PluginStorage;
	readonly i18n: PluginI18n;
	readonly ui: PluginUi;
	readonly log: PluginLogger;
	register<K extends ExtensionPointId>(point: K, contribution: ContributionOf<K>): Disposable;
	on<K extends keyof PluginEventMap & string>(
		event: K,
		listener: (payload: PluginEventMap[K]) => void
	): Disposable;
	on(event: string, listener: (payload: unknown) => void): Disposable;
	dispose(): void;
	readonly disposed: boolean;
}

export interface PluginDefinition {
	activate?: (ctx: PluginContext) => void | Promise<void>;
	deactivate?: (ctx: PluginContext) => void | Promise<void>;
	[key: string]: unknown;
}

export function definePlugin(definition: PluginDefinition): PluginDefinition {
	return definition;
}

export function isPluginDefinition(value: unknown): value is PluginDefinition {
	if (!value || typeof value !== 'object') return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.activate === 'function' ||
		typeof candidate.deactivate === 'function' ||
		Object.keys(candidate).length === 0
	);
}
