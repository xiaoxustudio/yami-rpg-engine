export default class SwitchHealthBar implements Script<Command> {
  // 接口属性
  operation!: 'enable' | 'disable' | 'switch'

  call(): void {
    PluginManager.HealthBar?.[this.operation]()
  }
}