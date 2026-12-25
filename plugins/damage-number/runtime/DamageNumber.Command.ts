export default definePlugin({
	name: 'PopupDamageNumber',
	activate(ctx) {
		ctx.register('script', {
			actor: undefined as unknown as Actor | undefined,
			style: undefined as unknown as 0 | 1 | 2 | 3 | 4 | 5,
			damage: undefined as unknown as number,
			call(): void {
				if (this.actor && typeof this.damage === 'number') {
					PluginManager.DamageNumber?.popup(this.actor, this.style, this.damage);
				}
			}
		});
	}
});
