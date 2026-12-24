export default definePlugin({
	name: 'Trigger_Tint',
	activate(ctx) {
		ctx.register('script', {
			minRed: undefined as unknown as number,
			maxRed: undefined as unknown as number,
			minGreen: undefined as unknown as number,
			maxGreen: undefined as unknown as number,
			minBlue: undefined as unknown as number,
			maxBlue: undefined as unknown as number,
			minGray: undefined as unknown as number,
			maxGray: undefined as unknown as number,
			trigger: undefined as unknown as Trigger,
			setup(trigger: Trigger) {
				this.trigger = trigger;
			},
			onStart(): void {
				const { animation } = this.trigger;
				if (animation !== null) {
					const tint = new Int16Array(4) as unknown as ImageTint;
					tint[0] = Math.randomInt(this.minRed, this.maxRed);
					tint[1] = Math.randomInt(this.minGreen, this.maxGreen);
					tint[2] = Math.randomInt(this.minBlue, this.maxBlue);
					tint[3] = Math.randomInt(this.minGray, this.maxGray);
					animation.tints.push(tint);
				}
			}
		});
	}
});
