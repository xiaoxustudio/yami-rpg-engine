export default definePlugin({
	name: 'SwitchHealthBar',
	activate(ctx) {
		ctx.register('script', {
			operation: undefined as unknown as 'enable' | 'disable' | 'switch',
			call(): void {
				PluginManager.HealthBar?.[this.operation]();
			}
		});
	}
});
