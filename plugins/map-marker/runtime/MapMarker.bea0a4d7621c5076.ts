declare global {
	interface SceneAnimation {
		[VERSION]: number;
	}
}

const VERSION: unique symbol = Symbol('MAP_MARKER_VERSION');

export default definePlugin({
	name: 'MapMarker',
	activate(ctx) {
		ctx.register('script', {
			animationId: undefined as unknown as string,
			motion: undefined as unknown as Enumeration | undefined,
			priority: undefined as unknown as number,
			motionName: undefined as unknown as string,
			position: undefined as unknown as Point,
			animation: undefined as unknown as SceneAnimation,
			onStart(): void {
				this.motionName = this.motion?.value ?? '';
				const data = Data.animations[this.animationId];
				if (data) {
					this.position = { x: 0, y: 0 };
					this.animation = new SceneAnimation(data);
					this.animation.setPosition(this.position);
					this.animation.priority = this.priority;
					this.animation.destroy = Function.empty;
					this.animation[VERSION] = 0;
					this.animation.temporary = true;
				}
			},
			set(x: number, y: number): void {
				const { animation } = this;
				const manager = Scene.animation;
				if (Scene.binding !== null && animation instanceof SceneAnimation) {
					this.position.x = x;
					this.position.y = y;
					// 如果动画已经添加到管理器中
					animation.parent?.remove(animation);
					// 否则添加到场景中
					manager.append(animation);
					const version = ++animation[VERSION];
					if (animation.setMotion(this.motionName)) {
						animation.restart();
						animation.onFinish(() => {
							Callback.push(() => {
								if (animation[VERSION] === version) {
									manager.remove(animation);
								}
							});
						});
					}
				}
			}
		});
	}
});
