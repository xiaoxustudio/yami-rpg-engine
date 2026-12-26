export type PluginPermission =
	| 'project:read'
	| 'project:write'
	| 'project:files'
	| 'user:files'
	| 'clipboard'
	| 'network'
	| 'shell'
	| 'preview:run';

export const KNOWN_PERMISSIONS: readonly PluginPermission[] = [
	'project:read',
	'project:write',
	'project:files',
	'user:files',
	'clipboard',
	'network',
	'shell',
	'preview:run'
];

export class CapabilityError extends Error {
	readonly permission: string;
	readonly pluginId: string | undefined;

	constructor(permission: string, pluginId?: string, detail?: string) {
		super(
			`[yami] plugin${pluginId ? ` "${pluginId}"` : ''} lacks permission "${permission}"${detail ? ` (${detail})` : ''}`
		);
		this.name = 'CapabilityError';
		this.permission = permission;
		this.pluginId = pluginId;
	}
}

export interface CapabilityGuard {
	has(permission: string): boolean;
	require(permission: string, detail?: string): void;
}
