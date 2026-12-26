import type { PluginInfo, ProjectSummary } from '@open-yami/plugin-sdk';

export interface SandboxCoreInfo {
	editor: string;
	core: string;
	pluginApi: string;
}

export interface SandboxPluginInit {
	pluginId: string;
	entryUrl: string;
	runtimeUrl: string;
	styleUrl?: string;
	sharedModules: Record<string, string>;
	plugin: PluginInfo;
	core: {
		info: SandboxCoreInfo;
		project: ProjectSummary | null;
	};
	settings: Record<string, Record<string, unknown>>;
	locale: string;
	manifest: Record<string, unknown>;
}

export interface SandboxHostApi {
	setHostHandler(handler: (pluginId: string, method: string, args?: unknown) => unknown): void;
	setNotificationHandler(handler: (pluginId: string, message: unknown) => void): void;
	createPlugin(init: SandboxPluginInit): Promise<void>;
	callPlugin(pluginId: string, method: string, args?: unknown): Promise<unknown>;
	destroyPlugin(pluginId: string): void;
}

export interface SandboxPluginApi {
	invoke(method: string, args?: unknown): Promise<unknown>;
	setRequestHandler(handler: (method: string, args?: unknown) => unknown): void;
	notify(message: unknown): void;
}

export interface SandboxComponentMarker {
	__yamiSandboxComponent: true;
	pluginId: string;
	point: string;
	id: string;
}

declare global {
	interface Window {
		yamiPluginSandbox?: SandboxHostApi;
		yamiPlugin?: SandboxPluginApi;
	}
}
