export default class Debug implements Script<Command> {
  // 接口属性
  operation!: string
  text!: string
  variable!: any
  actor?: Actor
  actorData!: 'instance' | 'attributes' | 'attribute'
  actorAttr!: string
  skill?: Skill
  skillData!: | 'instance' | 'attributes' | 'attribute'
  skillAttr!: string
  state?: State
  stateData!: 'instance' | 'attributes' | 'attribute'
  stateAttr!: string
  equipment?: Equipment
  equipmentData!: 'instance' | 'attributes' | 'attribute'
  equipmentAttr!: string
  item?: Item
  itemData!: 'instance' | 'attributes' | 'attribute'
  itemAttr!: string
  element?: Element
  elementData!: 'instance' | 'attributes' | 'attribute'
  elementAttr!: string

  call(): void {
    if (!Stats.debug) {
      return
    }
    // 打开开发者工具窗口
    if (this.operation.includes('output')) {
      require('electron').ipcRenderer.send('open-devTools')
    }
    // 调试操作分支
    switch (this.operation) {
      case 'output-text':
        return console.log(this.text)
      case 'output-local':
        return console.log(CurrentEvent.attributes)
      case 'output-variable':
        return console.log(this.variable)
      case 'output-actor':
        return this.outputObjectData(this.actor, this.actorData, this.actorAttr)
      case 'output-skill':
        return this.outputObjectData(this.skill, this.skillData, this.skillAttr)
      case 'output-state':
        return this.outputObjectData(this.state, this.stateData, this.stateAttr)
      case 'output-equipment':
        return this.outputObjectData(this.equipment, this.equipmentData, this.equipmentAttr)
      case 'output-item':
        return this.outputObjectData(this.item, this.itemData, this.itemAttr)
      case 'output-element':
        return this.outputObjectData(this.element, this.elementData, this.elementAttr)
    }
  }

  /**
   * 输出对象数据
   * @param object 对象实例
   * @param outputData 输出数据
   * @param attrKey 属性键
   */
  outputObjectData(object: any, outputData: string, attrKey: string): void {
    switch (outputData) {
      case 'instance':
        return console.log(object)
      case 'attributes':
        return console.log(object?.attributes)
      case 'attribute':
        return console.log(object?.attributes?.[attrKey])
    }
  }
}