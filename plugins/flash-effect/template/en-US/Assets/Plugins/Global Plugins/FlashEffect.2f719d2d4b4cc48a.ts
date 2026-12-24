const Tint: ImageTint = [0, 0, 0, 0]
let Red: number = 0
let Green: number = 0
let Blue: number = 0
let Gray: number = 0
let TintEasing: EasingMap
let Duration: number = 0

// 返回闪光效果类
export default class FlashEffect implements Script<Plugin> {
  // 接口属性
  red!: number
  green!: number
  blue!: number
  gray!: number
  easingId!: string
  duration!: number

  onStart(): void {
    // 设置参数到外部变量
    Red = this.red
    Green = this.green
    Blue = this.blue
    Gray = this.gray
    TintEasing = Easing.get(this.easingId)
    Duration = this.duration
    Tint[0] = Red
    Tint[1] = Green
    Tint[2] = Blue
    Tint[3] = Gray
  }

  /**
   * 添加闪光效果
   * @param actor 目标角色
   */
  flash(actor: Actor): void {
    const {x, y} = Scene.convert(actor)
    if (x >= Camera.animationLeft &&
      y >= Camera.animationTop &&
      x < Camera.animationRight &&
      y < Camera.animationBottom &&
      actor.animation !== null) {
      const {updaters, animation} = actor
      const updater = updaters.get('flashEffect')
      let elapsed = 0
      let tint: ImageTint
      if (updater) {
        tint = updater.tint
      } else {
        tint = [...Tint]
        animation.tints.push(tint)
      }
      updaters.set('flashEffect', {
        tint,
        protected: true,
        update: deltaTime => {
          elapsed += deltaTime
          const time = TintEasing.get(elapsed / Duration)
          const reverse = 1 - time
          tint[0] = Red * reverse
          tint[1] = Green * reverse
          tint[2] = Blue * reverse
          tint[3] = Gray * reverse
          if (elapsed >= Duration) {
            updaters.deleteDelay('flashEffect')
          }
        }
      })
    }
  }
}