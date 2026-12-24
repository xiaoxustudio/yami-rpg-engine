export default class DropItem implements Script<Command> {
  // 接口属性
  actor!: 'trigger' | 'local' | 'global'
  localActorKey!: string
  globalActorKey!: string
  type!: 'item' | 'equipment'
  itemId!: string
  equipmentId!: string
  min!: number
  max!: number
  dropRate!: number

  call(): void {
    if (this.dropRate === 1 || Math.random() < this.dropRate) {
      let actor
      switch (this.actor) {
        case 'trigger':
          actor = CurrentEvent.triggerActor
          break
        case 'local':
          actor = CurrentEvent.attributes[this.localActorKey]
          break
        case 'global':
          actor = Variable.get(this.globalActorKey)
          break
      }
      if (actor instanceof Actor) {
        let item
        switch (this.type) {
          case 'item': {
            const data = Data.items[this.itemId]
            if (data) {
              item = new Item(data)
              item.quantity = Math.randomInt(this.min, this.max)
            }
            break
          }
          case 'equipment': {
            const data = Data.equipments[this.equipmentId]
            if (data) {
              item = new Equipment(data)
            }
            break
          }
        }
        if (item) {
          PluginManager.DropItem?.drop(actor, item)
        }
      }
    }
  }
}