export default definePlugin({
	name: 'ObjectScript',
	activate(ctx) {
		ctx.register('script', {
			onStart(): void {}
		});
	}
});
