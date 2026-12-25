const Tint: ImageTint = [0, 0, 0, 0];
let Red: number = 0;
let Green: number = 0;
let Blue: number = 0;
let Gray: number = 0;
let TintEasing: EasingMap;
let Duration: number = 0;

// 返回闪光效果类
export default definePlugin({
	name: 'FlashEffect',
	activate(ctx) {
		ctx.register('script', {
			red: undefined as unknown as number,
			green: undefined as unknown as number,
			blue: undefined as unknown as number,
			gray: undefined as unknown as number,
			easingId: undefined as unknown as string,
			duration: undefined as unknown as number,
			onStart(): void {
				// 设置参数到外部变量
				Red = this.red;
				Green = this.green;
				Blue = this.blue;
				Gray = this.gray;
				TintEasing = Easing.get(this.easingId);
				Duration = this.duration;
				Tint[0] = Red;
				Tint[1] = Green;
				Tint[2] = Blue;
				Tint[3] = Gray;
			},
			flash(actor: Actor): void {
				const { x, y } = Scene.convert(actor);
				if (
					x >= Camera.animationLeft &&
					y >= Camera.animationTop &&
					x < Camera.animationRight &&
					y < Camera.animationBottom &&
					actor.animation !== null
				) {
					const { updaters, animation } = actor;
					const updater = updaters.get('flashEffect');
					let elapsed = 0;
					let tint: ImageTint;
					if (updater) {
						tint = updater.tint;
					} else {
						tint = [...Tint];
						animation.tints.push(tint);
					}
					updaters.set('flashEffect', {
						tint,
						protected: true,
						update: (deltaTime) => {
							elapsed += deltaTime;
							const time = TintEasing.get(elapsed / Duration);
							const reverse = 1 - time;
							tint[0] = Red * reverse;
							tint[1] = Green * reverse;
							tint[2] = Blue * reverse;
							tint[3] = Gray * reverse;
							if (elapsed >= Duration) {
								updaters.deleteDelay('flashEffect');
							}
						}
					});
				}
			}
		});
	}
});
