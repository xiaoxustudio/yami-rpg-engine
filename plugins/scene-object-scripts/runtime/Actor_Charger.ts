export default definePlugin({
	name: 'Actor_Charger',
	activate(ctx) {
		ctx.register('script', {
			currentKey: undefined as unknown as string,
			maximumKey: undefined as unknown as string,
			speedKey: undefined as unknown as string,
			actor: undefined as unknown as Actor,
			setup(actor: Actor) {
				this.actor = actor;
			},
			update(deltaTime: number): void {
				const { actor } = this;
				if (actor.active) {
					const { attributes } = actor;
					const target = attributes[this.currentKey];
					const maximum = attributes[this.maximumKey];
					const speed = attributes[this.speedKey];
					if (
						typeof target === 'number' &&
						typeof maximum === 'number' &&
						typeof speed === 'number' &&
						speed > 0 &&
						target < maximum
					) {
						attributes[this.currentKey] = Math.min(
							target + (speed * deltaTime) / 1000,
							maximum
						);
					}
				}
			}
		});
	}
});
