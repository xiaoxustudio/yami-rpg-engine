export default class PopupDamageNumber implements Script<Command> {
  actor?: Actor
  style!: 0 | 1 | 2 | 3 | 4 | 5
  damage!: number

  call(): void {
    if (this.actor && typeof this.damage === 'number') {
      PluginManager.DamageNumber?.popup(this.actor, this.style, this.damage)
    }
  }
}