export default class Trigger_BindActor implements Script<Trigger> {
  trigger: Trigger

  constructor(trigger: Trigger) {
    this.trigger = trigger
  }

  update(): void {
    const trigger = this.trigger
    const caster = trigger.caster
    if (caster) {
      trigger.x = caster.x
      trigger.y = caster.y
    }
  }
}