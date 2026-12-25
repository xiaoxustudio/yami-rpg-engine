// ******************************** 游戏手柄 ********************************

export default definePlugin({
	name: 'GamepadVibration',
	activate(ctx) {
		ctx.register('script', {
			startDelay: undefined as unknown as number,
			duration: undefined as unknown as number,
			weakMagnitude: undefined as unknown as number,
			strongMagnitude: undefined as unknown as number,
			onStart(): void {
				Game.on('quit', () => this.resetEffect());
			},
			call(): void {
				return this.playEffect();
			},
			getGamepad(): Gamepad | null {
				const pads = navigator.getGamepads();
				for (const pad of pads) {
					if (pad) return pad;
				}
				return null;
			},
			playEffect(): void {
				const pad = this.getGamepad();
				if (pad === null) return;
				// @ts-ignore
				if (pad.vibrationActuator?.type === 'dual-rumble') {
					pad.vibrationActuator.playEffect('dual-rumble', {
						startDelay: this.startDelay,
						duration: this.duration,
						weakMagnitude: this.weakMagnitude,
						strongMagnitude: this.strongMagnitude
					});
				}
			},
			resetEffect(): void {
				const pad = this.getGamepad();
				if (pad === null) return;
				// @ts-ignore
				if (pad.vibrationActuator?.type === 'dual-rumble') {
					pad.vibrationActuator.playEffect('dual-rumble', {
						startDelay: 0,
						duration: 0,
						weakMagnitude: 0,
						strongMagnitude: 0
					});
				}
			}
		});
	}
});
