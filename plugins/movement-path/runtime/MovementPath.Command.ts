export default definePlugin({
	name: 'SwitchMovementPath',
	activate(ctx) {
		ctx.register('script', {
			operation: undefined as unknown as 'enable' | 'disable' | 'switch',
			call(): void {
				PluginManager.MovementPath?.[this.operation]();
			}
		});
	}
});
