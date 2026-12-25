export default definePlugin({
	name: 'Trigger_RotateAroundCaster',
	activate(ctx) {
		ctx.register('script', {
			angularSpeed: undefined as unknown as number,
			trigger: undefined as unknown as Trigger,
			caster: undefined as unknown as Actor,
			casterX: undefined as unknown as number,
			casterY: undefined as unknown as number,
			angularSpeedRadians: undefined as unknown as number,
			onStart(trigger: Trigger): void {
				if (trigger instanceof Trigger && trigger.caster instanceof Actor) {
					this.trigger = trigger;
					this.caster = trigger.caster;
					this.casterX = this.caster.x;
					this.casterY = this.caster.y;
					this.angularSpeedRadians = Math.radians(this.angularSpeed) / 1000;
				} else {
					this.update = Function.empty;
				}
			},
			update(): void {
				const trigger = this.trigger;
				const caster = this.caster;
				// 计算相对于上一次角色位置的距离
				const distX = trigger.x - this.casterX;
				const distY = trigger.y - this.casterY;
				const dist = Math.sqrt(distX ** 2 + distY ** 2);
				const delta = this.angularSpeedRadians * trigger.deltaTime;
				const angle = Math.atan2(distY, distX) + delta;
				trigger.x = caster.x + Math.cos(angle) * dist;
				trigger.y = caster.y + Math.sin(angle) * dist;
				this.casterX = caster.x;
				this.casterY = caster.y;
			}
		});
	}
});
