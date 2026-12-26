declare module 'virtual:yami-dev-plugins' {
	import type { PluginManifest } from '@yami/plugin-sdk';

	export interface DevPluginSource {
		id: string;
		dir: string;
		entryUrl: string;
		manifest: PluginManifest;
	}

	export const devPlugins: DevPluginSource[];
	export default devPlugins;
}
