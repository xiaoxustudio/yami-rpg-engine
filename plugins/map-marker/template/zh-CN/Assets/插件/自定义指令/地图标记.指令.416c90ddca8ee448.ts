export default class SetMapMarker implements Script<Command> {
  // 接口属性
  position?: Point

  call(): void {
    if (this.position) {
      const {x, y} = this.position
      PluginManager.MapMarker?.set(x, y)
    }
  }
}