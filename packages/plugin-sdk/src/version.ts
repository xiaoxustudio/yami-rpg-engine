export const PLUGIN_API_VERSION = '2.0.0';
export const PLUGIN_MANIFEST_VERSION = 2;

export type PluginKind = 'editor' | 'runtime' | 'command' | 'script';

export const PLUGIN_KINDS: readonly PluginKind[] = ['editor', 'runtime', 'command', 'script'];

export const TEMPLATE_IDS = /^[a-z0-9][a-z0-9._-]*$/;

export function isPluginKind(value: unknown): value is PluginKind {
	return typeof value === 'string' && PLUGIN_KINDS.includes(value as PluginKind);
}

export function isTemplateId(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= 100 &&
		TEMPLATE_IDS.test(value)
	);
}

export function isTemplateLinkedKind(kind: PluginKind): boolean {
	return kind === 'runtime' || kind === 'command' || kind === 'script';
}
