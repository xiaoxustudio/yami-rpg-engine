// ******************************** 游戏手柄 ********************************

export default class GamepadVibration implements Script<Command> {
  // 接口属性
  startDelay!: number
  duration!: number
  weakMagnitude!: number
  strongMagnitude!: number

  onStart(): void {
    Game.on('quit', () => this.resetEffect())
  }

  call(): void {
    return this.playEffect()
  }

  /** 获取游戏手柄 */
  getGamepad(): Gamepad | null {
    const pads = navigator.getGamepads()
    for (const pad of pads) {
      if (pad) return pad
    }
    return null
  }

  /** 播放震动效果 */
  playEffect(): void {
    const pad = this.getGamepad()
    if (pad === null) return
    // @ts-ignore
    if (pad.vibrationActuator?.type === 'dual-rumble') {
      pad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: this.startDelay,
        duration: this.duration,
        weakMagnitude: this.weakMagnitude,
        strongMagnitude: this.strongMagnitude,
      })
    }
  }

  /** 重置震动效果 */
  resetEffect(): void {
    const pad = this.getGamepad()
    if (pad === null) return
    // @ts-ignore
    if (pad.vibrationActuator?.type === 'dual-rumble') {
      pad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: 0,
        weakMagnitude: 0,
        strongMagnitude: 0,
      })
    }
  }
}