export default definePlugin({
	name: 'SwitchTriggerShapeRenderer',
	activate(ctx) {
		ctx.register('script', {
			operation: undefined as unknown as 'enable' | 'disable' | 'switch',
			call(): void {
				PluginManager.TriggerShapeRenderer?.[this.operation]();
			}
		});
	}
});
