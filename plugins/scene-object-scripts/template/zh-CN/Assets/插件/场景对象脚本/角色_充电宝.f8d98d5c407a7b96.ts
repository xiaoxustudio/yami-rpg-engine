export default class Actor_Charger implements Script<Actor> {
  // 接口属性
  currentKey!: string
  maximumKey!: string
  speedKey!: string

  // 脚本属性
  actor: Actor

  constructor(actor: Actor) {
    this.actor = actor
  }

  update(deltaTime: number): void {
    const {actor} = this
    if (actor.active) {
      const {attributes} = actor
      const target = attributes[this.currentKey]
      const maximum = attributes[this.maximumKey]
      const speed = attributes[this.speedKey]
      if (typeof target === 'number' &&
        typeof maximum === 'number' &&
        typeof speed === 'number' &&
        speed > 0 && target < maximum) {
        attributes[this.currentKey] =
        Math.min(target + speed * deltaTime / 1000, maximum)
      }
    }
  }
}