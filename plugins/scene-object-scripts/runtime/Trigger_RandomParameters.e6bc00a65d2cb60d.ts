/**
 * 计算离散率
 * @param variance 离散度
 * @returns 随机离散值(-variance ~ + variance)
 */
const vary = (variance: number): number => {
	return variance === 0 ? 0 : variance * (Math.random() - Math.random());
};

export default definePlugin({
	name: 'Trigger_Adjustment',
	activate(ctx) {
		ctx.register('script', {
			speedDev: undefined as unknown as number,
			angleDev: undefined as unknown as number,
			durationDev: undefined as unknown as number,
			onStart(trigger: Trigger): void {
				if (this.speedDev !== 0) {
					const dev = vary(this.speedDev);
					const speed = Math.max(trigger.speed + dev, 0);
					trigger.setSpeed(speed);
				}
				if (this.angleDev !== 0) {
					const dev = vary(Math.radians(this.angleDev));
					const angle = Math.max(trigger.angle + dev, 0);
					trigger.setAngle(angle);
				}
				if (this.durationDev !== 0) {
					const dev = vary(this.durationDev);
					const duration = Math.max(trigger.duration + dev, 0);
					trigger.duration = duration;
				}
			}
		});
	}
});
