export default definePlugin({
	name: 'Button_Transition',
	activate(ctx) {
		ctx.register('script', {
			period: undefined as unknown as number,
			opacity: undefined as unknown as number,
			button: undefined as unknown as ButtonElement,
			state: 'normal' as string,
			elapsed: 0 as number,
			opacityFactor: 1 as number,
			onStart(element: ButtonElement): void {
				if (element instanceof ButtonElement) {
					this.button = element;
				} else {
					this.update = Function.empty;
				}
			},
			update(deltaTime: number): void {
				const state = this.button.activeMode;
				if (this.state !== state) {
					this.state = state;
					if (state !== 'hover') {
						this.elapsed = 0;
					}
					this.opacityFactor = 1;
					this.button.shadowImage.set({ opacity: this.button.imageOpacity });
				}
				if (state === 'hover') {
					const focuses = UI.focuses;
					const focus = focuses[focuses.length - 1];
					if (focus?.contains(this.button)) {
						const period = this.period;
						const opacity = this.opacity;
						const half = period / 2;
						const elapsed = (this.elapsed + deltaTime) % period;
						this.opacityFactor =
							(Math.abs(elapsed - half) / half) * (1 - opacity) + opacity;
						this.button.shadowImage.set({
							opacity: this.button.imageOpacity * this.opacityFactor
						});
						this.elapsed = elapsed;
					} else if (this.opacityFactor !== 1) {
						this.opacityFactor = 1;
						this.button.shadowImage.set({ opacity: this.button.imageOpacity });
						this.elapsed = 0;
					}
				}
			}
		});
	}
});
