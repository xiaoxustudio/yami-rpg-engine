export default class SwitchTriggerShapeRenderer implements Script<Command> {
  // 接口属性
  operation!: 'enable' | 'disable' | 'switch'

  call(): void {
    PluginManager.TriggerShapeRenderer?.[this.operation]()
  }
}