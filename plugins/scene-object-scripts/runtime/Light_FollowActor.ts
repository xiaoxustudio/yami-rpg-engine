export default definePlugin({
	name: 'Light_FollowActor',
	activate(ctx) {
		ctx.register('script', {
			actor: undefined as unknown as Actor,
			light: undefined as unknown as SceneLight,
			setup(light: SceneLight) {
				this.light = light;
			},
			update(): void {
				const { actor, light } = this;
				if (!actor.destroyed && actor.parent === Scene.actor) {
					light.x = actor.x;
					light.y = actor.y;
				}
			}
		});
	}
});
