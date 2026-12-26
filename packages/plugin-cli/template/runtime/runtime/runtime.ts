export default definePlugin({
	name: 'PluginScript',
	activate(ctx) {
		ctx.register('script', {
			onStart(): void {}
		});
	}
});
