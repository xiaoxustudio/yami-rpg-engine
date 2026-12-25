export default definePlugin({
	name: 'PlayFlashEffect',
	activate(ctx) {
		ctx.register('script', {
			actor: undefined as unknown as 'trigger' | 'caster' | 'local' | 'global',
			localActorKey: undefined as unknown as string,
			globalActorKey: undefined as unknown as string,
			call(): void {
				let actor;
				switch (this.actor) {
					case 'trigger':
						actor = CurrentEvent.triggerActor;
						break;
					case 'caster':
						actor = CurrentEvent.casterActor;
						break;
					case 'local':
						actor = CurrentEvent.attributes[this.localActorKey];
						break;
					case 'global':
						actor = Variable.get(this.globalActorKey);
						break;
				}
				if (actor instanceof Actor) {
					PluginManager.FlashEffect?.flash(actor);
				}
			}
		});
	}
});
