export default definePlugin({
	name: 'Trigger_BindActor',
	activate(ctx) {
		ctx.register('script', {
			trigger: undefined as unknown as Trigger,
			setup(trigger: Trigger) {
				this.trigger = trigger;
			},
			update(): void {
				const trigger = this.trigger;
				const caster = trigger.caster;
				if (caster) {
					trigger.x = caster.x;
					trigger.y = caster.y;
				}
			}
		});
	}
});
