export default class DialogueSystem implements Script<Command> {
  // 接口属性
  operation!: 'enable' | 'disable' | 'talk'
  position?: Point
  result?: VariableSetter

  call(): void {
    switch (this.operation) {
      case 'enable':
      case 'disable':
        PluginManager.DialogueSystem?.[this.operation]()
        break
      case 'talk':
        if (this.position) {
          const {x, y} = this.position
          if (typeof x === 'number' && typeof y === 'number') {
            const succeeded = !!PluginManager.DialogueSystem?.talk(x, y)
            this.result?.set(succeeded)
          }
        }
        break
    }
  }
}