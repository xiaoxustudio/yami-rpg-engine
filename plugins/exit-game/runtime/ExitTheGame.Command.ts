export default definePlugin({
	name: 'ExitTheGame',
	activate(ctx) {
		ctx.register('script', {
			call(): void {
				if (Stats.shell === 'electron') {
					window.close();
				}
			}
		});
	}
});
