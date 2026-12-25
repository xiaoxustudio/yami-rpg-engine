export default definePlugin({
	name: 'Trigger_Tracker',
	activate(ctx) {
		ctx.register('script', {
			range: undefined as unknown as number,
			angularSpeed: undefined as unknown as number,
			angularSpeedDev: undefined as unknown as number,
			trigger: undefined as unknown as Trigger,
			target: undefined as unknown as Actor,
			onStart(trigger: Trigger): void {
				if (!trigger.caster) {
					this.update = Function.empty;
					return;
				}
				this.trigger = trigger;
				const dev = this.vary(this.angularSpeedDev);
				const angle = Math.max(this.angularSpeed + dev, 0);
				this.angularSpeed = Math.radians(angle);
				this.searchTarget();
			},
			update(): void {
				let target = this.target;
				if (!target.active) {
					this.searchTarget();
					target = this.target;
					if (!target) return;
				}
				const trigger = this.trigger;
				const distX = target.x - trigger.x;
				const distY = target.y - trigger.y;
				const sAngle = trigger.angle;
				const dAngle = Math.atan2(distY, distX);
				const iAngle = dAngle - sAngle;
				const diff = Math.abs(iAngle);
				if (diff < 0.0001) return;
				const angle = Math.modRadians(iAngle);
				const step = Math.min((this.angularSpeed * trigger.deltaTime) / 1000, diff);
				trigger.angle += angle < Math.PI ? step : -step;
				trigger.updateVelocity();
			},
			vary(variance: number): number {
				return variance === 0 ? 0 : variance * (Math.random() - Math.random());
			},
			searchTarget(): void {
				const range = this.range;
				const trigger = this.trigger;
				const caster = trigger.caster!;
				const inspector = Actor.inspectors[trigger.selector];
				const targets = CacheList.instance as CacheList<Actor>;
				const { x, y } = caster;
				const left = x - range;
				const top = y - range;
				const right = x + range;
				const bottom = y + range;
				const cells = Scene.actor.partition.get(left, top, right, bottom);
				const count = cells.count;
				const rangeSquared = range ** 2;
				let targetCount = 0;
				for (let i = 0; i < count; i++) {
					const actors = cells[i]!;
					const length = actors.length;
					for (let i = 0; i < length; i++) {
						const actor = actors[i] as Actor;
						if (actor.active && inspector(caster, actor)) {
							const distSquared = (x - actor.x) ** 2 + (y - actor.y) ** 2;
							if (distSquared < rangeSquared) {
								targets[targetCount++] = actor;
							}
						}
					}
				}
				if (targetCount !== 0) {
					const index = Math.floor(Math.random() * targetCount);
					this.target = targets[index]!;
				} else {
					trigger.updaters.remove(this);
				}
			}
		});
	}
});
