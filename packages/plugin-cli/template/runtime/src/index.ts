import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import pkg from '../package.json';

const manifest = (pkg as { yami?: { plugin?: PluginManifest } }).yami?.plugin;
const contributes = manifest?.contributes ?? {};

export default definePlugin({
	activate(ctx) {
		for (const contribution of contributes['runtime.plugins'] ?? []) {
			ctx.register('runtime.plugins', contribution);
		}
		for (const contribution of contributes['runtime.commands'] ?? []) {
			ctx.register('runtime.commands', contribution);
		}
		for (const contribution of contributes['runtime.commandGroups'] ?? []) {
			ctx.register('runtime.commandGroups', contribution);
		}
		for (const contribution of contributes['runtime.scripts'] ?? []) {
			ctx.register('runtime.scripts', contribution);
		}
	},
	deactivate() {}
});
