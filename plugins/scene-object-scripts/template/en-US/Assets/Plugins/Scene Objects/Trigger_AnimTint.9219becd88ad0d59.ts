export default class Trigger_Tint implements Script<Trigger> {
  // 接口属性
  minRed!: number
  maxRed!: number
  minGreen!: number
  maxGreen!: number
  minBlue!: number
  maxBlue!: number
  minGray!: number
  maxGray!: number

  // 脚本属性
  trigger: Trigger

  constructor(trigger: Trigger) {
    this.trigger = trigger
  }

  onStart(): void {
    const {animation} = this.trigger
    if (animation !== null) {
      const tint = new Int16Array(4) as unknown as ImageTint
      tint[0] = Math.randomInt(this.minRed, this.maxRed)
      tint[1] = Math.randomInt(this.minGreen, this.maxGreen)
      tint[2] = Math.randomInt(this.minBlue, this.maxBlue)
      tint[3] = Math.randomInt(this.minGray, this.maxGray)
      animation.tints.push(tint)
    }
  }
}