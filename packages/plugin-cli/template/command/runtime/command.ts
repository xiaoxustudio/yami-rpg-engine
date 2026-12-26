export default definePlugin({
	name: 'CommandScript',
	activate(ctx) {
		ctx.register('script', {
			call(): void {}
		});
	}
});
