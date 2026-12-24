export default class PlayFlashEffect implements Script<Command> {
  // 接口属性
  actor!: 'trigger' | 'caster' | 'local' | 'global'
  localActorKey!: string
  globalActorKey!: string

  call(): void {
    let actor
    switch (this.actor) {
      case 'trigger':
        actor = CurrentEvent.triggerActor
        break
      case 'caster':
        actor = CurrentEvent.casterActor
        break
      case 'local':
        actor = CurrentEvent.attributes[this.localActorKey]
        break
      case 'global':
        actor = Variable.get(this.globalActorKey)
        break
    }
    if (actor instanceof Actor) {
      PluginManager.FlashEffect?.flash(actor)
    }
  }
}