export default class Light_FollowActor implements Script<SceneLight> {
  // 接口属性
  actor!: Actor

  // 脚本属性
  light: SceneLight

  constructor(light: SceneLight) {
    this.light = light
  }

  update(): void {
    const {actor, light} = this
    if (!actor.destroyed && actor.parent === Scene.actor) {
      light.x = actor.x
      light.y = actor.y
    }
  }
}