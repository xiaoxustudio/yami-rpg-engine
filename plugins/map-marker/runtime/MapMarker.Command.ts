export default definePlugin({
	name: 'SetMapMarker',
	activate(ctx) {
		ctx.register('script', {
			position: undefined as unknown as Point | undefined,
			call(): void {
				if (this.position) {
					const { x, y } = this.position;
					PluginManager.MapMarker?.set(x, y);
				}
			}
		});
	}
});
