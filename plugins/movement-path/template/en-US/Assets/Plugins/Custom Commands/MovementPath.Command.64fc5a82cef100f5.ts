export default class SwitchMovementPath implements Script<Command> {
  // 接口属性
  operation!: 'enable' | 'disable' | 'switch'

  call(): void {
    PluginManager.MovementPath?.[this.operation]()
  }
}