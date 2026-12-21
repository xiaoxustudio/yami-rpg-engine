export async function loadDevPluginSources() {
	const module = await import('virtual:yami-dev-plugins');
	return module.devPlugins ?? [];
}
