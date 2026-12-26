/** 键值映射表 */
type HashMap<T> = {[key: string]: T | undefined}

type AnimationLayerContext = any

type RegionPositionMode = string

/** 属性映射表 */
type AttributeMap = HashMap<AttributeValue>

/** 属性值 */
type AttributeValue = boolean | number | string | object

/** 坐标点对象 */
type Point = {x: number, y: number}

/** 光线采样模式 */
type LightSamplingMode = 'raw' | 'global' | 'anchor' | 'ambient'

/** 回调函数 */
type CallbackFunction = () => void

/** 事件回调函数 */
type EventCallback = (event?: any) => void

/** 图像裁剪区域 */
type ImageClip = [x: number, y: number, width: number, height: number]

/** 图像色调数组 */
type ImageTint = [red: number, green: number, blue: number, gray: number]

/** 图像色调选项 */
type ImageTintOptions = {red?: number, green?: number, blue?: number, gray?: number}

/** RGBA颜色数组 */
type ColorArray = [red: number, green: number, blue: number, alpha: number]

/** 更新器模块 */
interface UpdaterModule {
  [key: string]: any
  /**
   * 更新函数
   * @param deltaTime 增量时间(毫秒)
   */
  update(deltaTime: number): void
}

/** 渲染器模块 */
interface RendererModule {
  [key: string]: any
  /**
   * 渲染函数
   */
  render(): void
}
/** 角色文件数据 */
type ActorFile = {
  id: string //+
  path: string //+
  portrait: string
  clip: ImageClip
  animationId: string
  idleMotion: string
  moveMotion: string
  rotatable: boolean
  passage: keyof ActorPassageMap
  speed: number
  shape: string
  size: number
  weight: number
  immovable: boolean
  scale: number
  priority: number
  inherit: string
  parent?: ActorFile //+
  sprites: Array<InitialSprite>
  attributes: Array<InitialAttribute>
  skills: Array<InitialSkill>
  equipments: Array<InitialEquipment>
  inventory: Array<InitialInventoryAsset>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 初始精灵 */
type InitialSprite = {
  id: string
  image: string
}

/** 初始属性 */
type InitialAttribute = {
  key: string
  value: boolean | number | string
}

/** 初始技能 */
type InitialSkill = {
  id: string
  key: string
}

/** 初始装备 */
type InitialEquipment = {
  id: string
  slot: string
}

/** 初始库存资产 */
type InitialInventoryAsset = InitialInventoryItem | InitialInventoryEquipment | InitialInventoryMoney

/** 初始库存物品 */
type InitialInventoryItem = {
  type: 'item'
  id: string
  quantity: number
}

/** 初始库存装备 */
type InitialInventoryEquipment = {
  type: 'equipment'
  id: string
}

/** 初始库存金钱 */
type InitialInventoryMoney = {
  type: 'money'
  money: number
}

/** 角色通行区域映射表 */
type ActorPassageMap = {
  land: 0
  water: 1
  unrestricted: -1
}

/** 角色存档数据 */
type ActorSaveData = {
  visible: boolean
  entityId: string
  presetId: string
  selfVarId: string
  fileId: string
  teamId: string
  active: boolean
  passage: number
  priority: number
  name: string
  x: number
  y: number
  scale: number
  angle: number
  portrait: string
  clip: ImageClip
  sprites: HashMap<string>
  weight: number
  motions: {
    idle: string
    move: string
  }
  movementSpeed: number
  movementFactor: number
  attributes: AttributeMap
  animations: Array<AnimationComponentSaveData>
  skills: Array<SkillSaveData>
  states: Array<StateSaveData>
  equipments: Array<EquipmentSaveData>
  cooldowns: Array<CooldownItem>
  shortcuts: Array<ShortcutSaveData>
  inventory: InventorySaveData
}

/** 玩家队伍存档数据 */
type PartySaveData = {
  /** 玩家角色的ID(暂定) */
  player: string
  /** 玩家队伍成员的ID数组 */
  members: Array<string>
}

/** 队伍项目 */
type TeamItem = {
  id: string
  name: string
  color: string
  index: number
  relations: HashMap<number>
  collisions: HashMap<number>
}

/** 解包的队伍数据 */
type UnpackedTeamData = {
  relationsMap: HashMap<HashMap<number>>
  collisionsMap: HashMap<HashMap<number>>
}

/** 队伍存档数据 */
type TeamSaveData = {
  /** 队伍的ID列表 */
  keys: Array<string>
  /** 队伍的敌友关系编码 */
  relations: string
  /** 队伍的碰撞开关编码 */
  collisions: string
}

/** 技能存档数据 */
type SkillSaveData = {
  id: string
  cooldown: number
  duration: number
  attributes: AttributeMap
}

/** 状态存档数据 */
type StateSaveData = {
  id: string
  caster: string
  currentTime: number
  duration: number
  attributes: AttributeMap
}

/** 装备存档数据 */
type EquipmentSaveData = {
  id: string
  slot: string
  order: number
  attributes: AttributeMap
}

/** 库存存档数据 */
type InventorySaveData = {
  ref?: string
  list: Array<ItemSaveData | EquipmentSaveData>
  money: number
}

/** 库存引用数据列表 */
type InventoryReferenceList = Array<{
  actor: Actor
  ref: string
}>

/** 物品存档数据 */
type ItemSaveData = {
  id: string
  order: number
  quantity: number
}

/** 快捷项存档数据 */
type ShortcutSaveData = {
  key: string
  id: string
}

/** 角色动作存档数据 */
type ActorMotionSaveData = {
  idle: string
  move: string
}

/** 动画组件存档数据 */
type AnimationComponentSaveData = {
  id: string
  key: string
  rotatable: boolean
  syncAngle: boolean
  angle: number
  scale: number
  speed: number
  opacity: number
  order: number
  offsetY: number
  motion?: string
  images?: HashMap<string>
}
/** 动画文件数据 */
type AnimationFile = {
  id: string //+
  path: string //+
  images: HashMap<string> //+
  sprites: HashMap<AnimationSpriteData> //*
  motions: HashMap<AnimationMotionData> //*
}

/** 动画精灵数据 */
type AnimationSpriteData = {
  name: string
  id: string
  image: string
  hframes: number
  vframes: number
}

/** 动画动作数据 */
type AnimationMotionData = {
  class: 'motion'
  id: string
  name: string //+
  mode: AnimationMotionMode
  skip: boolean
  loop: boolean
  loopStart: number
  dirCases: Array<AnimationDirectionData>
  dirList: Array<AnimationDirectionMap> //+
}

/** 动画方向数据 */
type AnimationDirectionData = {
  layers: Array<AnimationLayer>
  loopStart: number //+
  length: number //+
}

/** 动画光线采样模式映射表 */
type AnimationLightSamplingModes = {raw: 0, global: 1, anchor: 2}

/** 动画方向列表的映射表 */
type AnimationDirectionListMap = {
  '1-dir': Array<AnimationDirectionMap>
  '2-dir': Array<AnimationDirectionMap>
  '4-dir': Array<AnimationDirectionMap>
  '8-dir': Array<AnimationDirectionMap>
  '1-dir-mirror': Array<AnimationDirectionMap>
  '2-dir-mirror': Array<AnimationDirectionMap>
  '3-dir-mirror': Array<AnimationDirectionMap>
  '5-dir-mirror': Array<AnimationDirectionMap>
}

/** 动画动作模式 */
type AnimationMotionMode = keyof AnimationDirectionListMap

/** 动画方向映射 */
type AnimationDirectionMap = {
  index: number
  mirror: boolean
}

/** 动画图层 */
type AnimationLayer = AnimationJointLayer | AnimationSpriteLayer | AnimationParticleLayer | AnimationSoundLayer

/** 动画帧 */
type AnimationFrame = AnimationJointFrame | AnimationSpriteFrame | AnimationParticleFrame | AnimationSoundFrame

/** 动画关节图层 */
type AnimationJointLayer = {
  class: 'joint'
  name: string
  expanded: boolean
  hidden: boolean
  locked: boolean
  frames: Array<AnimationJointFrame>
  children: Array<AnimationLayer>
}

/** 动画关节帧 */
type AnimationJointFrame = {
  start: number
  end: number
  easingId: string
  x: number
  y: number
  rotation: number
  scaleX: number
  scaleY: number
  opacity: number
}

/** 动画精灵图层 */
type AnimationSpriteLayer = {
  class: 'sprite'
  name: string
  hidden: boolean
  locked: boolean
  sprite: string
  blend: BlendingMode
  light: SpriteLightSamplingMode
  frames: Array<AnimationSpriteFrame>
}

/** 精灵光线采样模式 */
type SpriteLightSamplingMode = 'raw' | 'global' | 'anchor'

/** 动画精灵帧 */
type AnimationSpriteFrame = {
  start: number
  end: number
  easingId: string
  anchorX: number
  anchorY: number
  pivotX: number
  pivotY: number
  x: number
  y: number
  rotation: number
  scaleX: number
  scaleY: number
  opacity: number
  spriteX: number
  spriteY: number
  tint: ImageTint
}

/** 动画粒子层 */
type AnimationParticleLayer = {
  class: 'particle'
  name: string
  hidden: boolean
  locked: boolean
  particleId: string
  position: AnimationParticlePosition
  angle: AnimationParticleAngle
  order: AnimationParticleOrder
  frames: Array<AnimationParticleFrame>
}

/** 动画粒子位置 */
type AnimationParticlePosition = 'absolute' | 'relative'

/** 动画粒子角度 */
type AnimationParticleAngle = 'default' | 'inherit'

/** 动画粒子绘制顺序 */
type AnimationParticleOrder = 'before' | 'after'

/** 动画粒子帧 */
type AnimationParticleFrame = {
  start: number
  end: number
  easingId: string
  x: number
  y: number
  rotation: number
  scaleX: number
  scaleY: number
  opacity: number
  scale: number
  speed: number
}

/** 动画音效层 */
type AnimationSoundLayer = {
  class: 'sound'
  name: string
  hidden: boolean
  locked: boolean
  playbackRate: AnimationSoundPlaybackRate
  frames: Array<AnimationSoundFrame>
}

/** 动画音效播放速度 */
type AnimationSoundPlaybackRate = 'default' | 'inherit'

/** 动画音效帧 */
type AnimationSoundFrame = {
  start: number
  end: number
  sound: string
  volume: number
}

/** 动画图层上下文 */
type AnimationFrameContext = {
  animation: AnimationPlayer
  parent: AnimationLayerContext
  layer: AnimationLayer
  frame: AnimationFrame | null
  tint: Int16Array | null
  emitter: AnimationParticleEmitter | null
  matrix: Matrix
  anchorX: number
  anchorY: number
  pivotX: number
  pivotY: number
  opacity: number
  version: number
  update(frame: AnimationFrame, time?: number, next?: AnimationFrame): void
  reset(): void
}

/** 动画粒子发射器 */
interface AnimationParticleEmitter extends SceneParticleEmitter {
  disabled: boolean
}
/** HTML音频播放器 */
interface HTMLAudioPlayer extends HTMLAudioElement {
  guid: string
}

/** HTML音频播放器(版本2) */
interface HTMLAudioPlayer2 extends HTMLAudioElement {
  guid: string
  timestamp: number
  source: MediaElementAudioSourceNode
  update: (timestamp: number) => void
  onStop(): void
}

/** 音频存档数据 */
type AudioSaveData = {
  guid: string
  offset: number
}

/** 音频类型 */
type AudioType = 'bgm' | 'bgs' | 'cv' | 'se'
/** 摄像机震动模式 */
type CameraShakeMode = 'random' | 'horizontal' | 'vertical'

/** 摄像机存档数据 */
type CameraSaveData = {
  target: string
  x: number
  y: number
  zoom: number
}
/** 指令数据 */
type CommandData = {
  id: string
  params: HashMap<any>
}

/** 指令数据列表 */
interface CommandDataList extends Array<CommandData | CommandFunction> {
  path: string
}

/** 指令函数 */
type CommandFunction = () => boolean

/** 指令堆栈封装器 */
type CommandStackWrap = [CommandFunctionList, number]

/** 编译时指令上下文 */
type CompileTimeCommandContext = {
  commands: CommandFunctionList
  index: number
  loop: boolean
  foreach: ForEachCommandContext | null
  path: string
}

/** 编译时跳转上下文 */
type compileTimeJumpContext = {
  operation: 'jump' | 'save-jump'
  label: string
  commands: CommandFunctionList
  index: number
}

/** 编译时标签上下文 */
type compileTimeLabelContext = {
  commands: CommandFunctionList
  index: number
}

/** 编译时返回上下文 */
type compileTimeReturnContext = {
  commands: CommandFunctionList
  index: number
}

/** 遍历指令上下文 */
type ForEachCommandContext = {
  list: Array<any>
  index: number
  reset(): void
}

/** 过渡指令上下文 */
type TransitionCommandContext = {
  elapsed: number
  start: number
  end: number
  duration: number
}

/** 角色属性键 */
type ActorAttributeKey = string

/** 技能属性键 */
type SkillAttributeKey = string

/** 状态属性键 */
type StateAttributeKey = string

/** 装备属性键 */
type EquipmentAttributeKey = string

/** 装备槽的键 */
type EquipmentSlotKey = string

/** 物品属性键 */
type ItemAttributeKey = string

/** 元素属性键 */
type ElementAttributeKey = string

/** 快捷键 */
type ShortcutKey = string

/** 变量访问器 */
type VariableGetter =
{
  type: 'local' | 'global'
  key: string
}
|
{
  type: 'self'
}
|
{
  type: 'actor'
  actor: ActorGetter
  key: ActorAttributeKey
}
|
{
  type: 'skill'
  skill: SkillGetter
  key: SkillAttributeKey
}
|
{
  type: 'state'
  state: StateGetter
  key: StateAttributeKey
}
|
{
  type: 'equipment'
  equipment: EquipmentGetter
  key: EquipmentAttributeKey
}
|
{
  type: 'item'
  item: ItemGetter
  key: ItemAttributeKey
}
|
{
  type: 'element'
  element: ElementGetter
  key: ElementAttributeKey
}

/** 脚本变量访问器 */
type ScriptVariableGetter = VariableGetter & {
  getter: 'variable'
}

/** 对象变量访问器 */
type ObjectVariableGetter =
{
  type: 'local' | 'global'
  key: string
}
|
{
  type: 'element'
  element: ElementGetter
  key: ElementAttributeKey
}

/** 角色访问器 */
type ActorGetter =
{
  type: 'trigger' | 'caster' | 'latest' | 'target' | 'player'
}
|
{
  type: 'member'
  memberId: number
}
|
{
  type: 'global'
  actorId: string
}
|
{
  type: 'by-id'
  presetId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本角色访问器 */
type ScriptActorGetter = ActorGetter & {
  getter: 'actor'
}

/** 技能访问器 */
type SkillGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'by-key'
  actor: ActorGetter
  key: ShortcutKey
}
|
{
  type: 'by-id'
  actor: ActorGetter
  skillId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本技能访问器 */
type ScriptSkillGetter = SkillGetter & {
  getter: 'skill'
}

/** 状态访问器 */
type StateGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'by-id'
  actor: ActorGetter
  stateId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本状态访问器 */
type ScriptStateGetter = StateGetter & {
  getter: 'state'
}

/** 装备访问器 */
type EquipmentGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'by-slot'
  actor: ActorGetter
  slot: EquipmentSlotKey
}
|
{
  type: 'by-id-equipped' | 'by-id-inventory'
  actor: ActorGetter
  equipmentId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本装备访问器 */
type ScriptEquipmentGetter = EquipmentGetter & {
  getter: 'equipment'
}

/** 物品访问器 */
type ItemGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'by-key'
  actor: ActorGetter
  key: ShortcutKey
}
|
{
  type: 'by-id'
  actor: ActorGetter
  itemId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本物品访问器 */
type ScriptItemGetter = ItemGetter & {
  getter: 'item'
}

/** 位置访问器 */
type PositionGetter =
{
  type: 'absolute' | 'relative'
  x: number
  y: number
}
|
{
  type: 'actor'
  actor: ActorGetter
}
|
{
  type: 'trigger'
  trigger: TriggerGetter
}
|
{
  type: 'light'
  light: LightGetter
}
|
{
  type: 'region'
  region: RegionGetter
  mode: RegionPositionMode
}
|
{
  type: 'object'
  objectId: string
}
|
{
  type: 'mouse'
}

/** 脚本位置访问器 */
type ScriptPositionGetter = PositionGetter & {
  getter: 'position'
}

/** 角度访问器 */
type AngleGetter =
{
  type: 'position'
  position: PositionGetter
}
|
{
  type: 'absolute' | 'relative' | 'direction'
  degrees: number
}
|
{
  type: 'random'
}

/** 脚本角度访问器 */
// interface ScriptAngleGetter extends AngleGetter {
//   getter: 'angle'
// }

/** 触发器访问器 */
type TriggerGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本触发器访问器 */
// interface ScriptTriggerGetter extends TriggerGetter {
//   getter: 'trigger'
// }

/** 光源访问器 */
type LightGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'by-id'
  presetId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本光源访问器 */
// interface ScriptLightGetter extends LightGetter {
//   getter: 'light'
// }

/** 区域访问器 */
type RegionGetter =
{
  type: 'trigger'
}
|
{
  type: 'by-id'
  presetId: string
}

/** 脚本区域访问器 */
type ScriptRegionGetter = RegionGetter & {
  getter: 'region'
}

/** 瓦片地图访问器 */
type TilemapGetter =
{
  type: 'trigger'
}
|
{
  type: 'by-id'
  presetId: string
}|{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 脚本瓦片地图访问器 */
type ScriptTilemapGetter = TilemapGetter & {
  getter: 'tilemap'
}

/** 场景对象访问器 */
type ObjectGetter =
{
  type: 'trigger' | 'latest'
}
|
{
  type: 'by-id'
  presetId: string
}
|
{
  type: 'variable'
  variable: ObjectVariableGetter
}

/** 元素访问器 */
type ElementGetter =
{
  type: 'trigger' | 'latest' | 'focus'
}
|
{
  type: 'by-id'
  presetId: string
}
|
{
  type: 'by-ancestor-and-id'
  ancestor: ElementGetter
  presetId: string
}
|
{
  type: 'by-index'
  parent: ElementGetter
  index: number
}
|
{
  type: 'by-button-index'
  focus: ElementGetter
  index: number
}
|
{
  type: 'selected-button'
  focus: ElementGetter
}
|
{
  type: 'parent' | 'variable'
  variable: ObjectVariableGetter
}

/** 指令参数类型 */
type CommandParameterType = 'boolean' | 'number' | 'string'

/** 脚本元素访问器 */
type ScriptElementGetter = ElementGetter & {
  getter: 'element'
}
/** 元数据清单 */
type Manifest = {
  actors: Array<CommonFileMeta>
  skills: Array<CommonFileMeta>
  triggers: Array<CommonFileMeta>
  items: Array<CommonFileMeta>
  equipments: Array<CommonFileMeta>
  states: Array<CommonFileMeta>
  events: Array<CommonFileMeta>
  scenes: Array<SceneFileMeta>
  tilesets: Array<TileFileMeta>
  ui: Array<CommonFileMeta>
  animations: Array<CommonFileMeta>
  particles: Array<CommonFileMeta>
  images: Array<CommonFileMeta>
  audio: Array<CommonFileMeta>
  videos: Array<CommonFileMeta>
  fonts: Array<FontFileMeta>
  script: Array<ScriptFileMeta>
  others: Array<CommonFileMeta>
  guidMap: HashMap<FileMeta> //+
  pathMap: HashMap<FileMeta> //+
}

/** 数据文件名称 */
type DataFileName =
| 'attribute'
| 'enumeration'
| 'localization'
| 'easings'
| 'teams'
| 'autotiles'
| 'variables'
| 'plugins'
| 'commands'

/** 打包的元数据列表键 */
type PackedMetaListKey =
| 'scenes'
| 'actors'
| 'skills'
| 'triggers'
| 'items'
| 'equipments'
| 'states'
| 'events'
| 'ui'
| 'animations'
| 'particles'
| 'tilesets'

/** 文件元数据 */
type FileMeta = CommonFileMeta | SceneFileMeta | TileFileMeta | FontFileMeta | ScriptFileMeta

/** 普通文件元数据 */
interface CommonFileMeta {
  guid: string
  path: string
  size?: number
}

/** 场景文件元数据 */
interface SceneFileMeta extends CommonFileMeta {
  x: number
  y: number
}

/** 图块文件元数据 */
interface TileFileMeta extends CommonFileMeta {
  x: number
  y: number
}

/** 字体文件元数据 */
interface FontFileMeta extends CommonFileMeta {
  name?: string
}

/** 脚本文件元数据 */
interface ScriptFileMeta extends CommonFileMeta {
  parameters: Array<ScriptParameter>
}

/** 项目配置文件 */
type ConfigFile = {
  gameId: string
  deployed: boolean
  preload: 'never' | 'always' | 'deployed'
  deadzone: number
  window: {
    title: string
    width: number
    height: number
    display: 'windowed' | 'maximized' | 'fullscreen'
  }
  resolution: {
    width: number
    height: number
    sceneScale: number
    uiScale: number
  }
  scene: {
    padding: number
    animationInterval: number
  }
  tileArea: ExpansionArea
  animationArea: ExpansionArea
  lightArea: ExpansionArea
  virtualAxis: {
    up: string
    down: string
    left: string
    right: string
  }
  collision: {
    actor: {
      enabled: boolean
    }
    scene: {
      enabled: boolean
      actorSize: number
    }
    trigger: {
      collideWithActorShape: boolean
    }
  }
  text: {
    importedFonts: Array<string>
    fontFamily: string
    highDefinition: boolean
  }
  actor: {
    tempAttributes: Array<InitialAttribute>
  }
  animation: {
    frameRate: number
  }
  soundAttenuation: {
    distance: number
    easingId: string
  }
  webgl: {
    desynchronized: boolean
    textureMagFilter: 'nearest' | 'linear'
    textureMinFilter: 'nearest' | 'linear'
  }
  script: {
    autoCompile: boolean
  }
  save: {
    location: 'app-data' | 'documents' | 'local'
    subdir: string
  }
  localization: {
    languages: Array<{
      name: string
      font: string
      scale: number
    }>
    default: string
  }
  startPosition: {
    sceneId: string
    x: number
    y: number
  }
  indexedColors: Array<{
    name: string
    code: string
  }>
}

/** 渲染扩张区域 */
type ExpansionArea = {
  expansionTop: number
  expansionLeft: number
  expansionRight: number
  expansionBottom: number
}

/** 事件文件数据 */
type EventFile = {
  id: string //+
  path: string //+
  type: GlobalEventType
  enabled: boolean
  priority: boolean
  namespace: boolean
  returnType: GlobalEventReturnType
  description: string
  parameters: Array<GlobalEventParameter>
  commands: CommandDataList
}

/** 技能文件数据 */
type SkillFile = {
  id: string //+
  path: string //+
  filename: string //+
  icon: string
  clip: ImageClip
  inherit: string
  parent?: SkillFile //+
  attributes: Array<InitialAttribute>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 状态文件数据 */
type StateFile = {
  id: string //+
  path: string //+
  icon: string
  clip: ImageClip
  inherit: string
  parent?: StateFile //+
  attributes: Array<InitialAttribute>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 装备文件数据 */
type EquipmentFile = {
  id: string //+
  path: string //+
  filename: string //+
  icon: string
  clip: ImageClip
  inherit: string
  parent?: EquipmentFile //+
  attributes: Array<InitialAttribute>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 物品文件数据 */
type ItemFile = {
  id: string //+
  path: string //+
  filename: string //+
  icon: string
  clip: ImageClip
  inherit: string
  parent?: ItemFile //+
  attributes: HashMap<InitialAttribute> //*
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 过渡曲线 */
type EasingData = {
  id: string
  key: string
  name: string
  points: Array<Point>
}

/** 队伍文件数据 */
type TeamsFile = {
  list: Array<{
    id: string
    name: string
    color: string
  }>
  relations: string
  collisions: string
}

/** 插件文件数据 */
type PluginsFile = Array<ScriptData>

/** 脚本数据 */
type ScriptData = {
  id: string
  enabled: boolean
  parameters: HashMap<any>
  initialized?: true //+
}

/** 自定义指令文件数据 */
type CommandsFile = Array<{
  id: string
  enabled: boolean
  alias: string
  keywords: string
  parameters: {} //+
}>

/** 扩展参数选项 */
interface RuntimeExtensionParameterOption {
  label?: string
  value: any
}

/** 扩展参数定义 */
interface RuntimeExtensionParameter {
  key: string
  type: string
  value?: any
  default?: any
  options?: Array<RuntimeExtensionParameterOption | boolean | number | string>
  [key: string]: any
}

/** 扩展贡献项 */
interface RuntimeExtensionContribution {
  id: string
  title?: string
  description?: string
  script?: string
  template?: string
  pluginId?: string
  groupId?: string
  parameters?: Array<RuntimeExtensionParameter>
  [key: string]: any
}

/** 扩展指令组 */
type RuntimeExtensionCommandGroup = {
  id: string
  title?: string
  description?: string
  order?: number
  template?: string
  pluginId?: string
  [key: string]: any
}

/** 扩展运行时清单 */
type RuntimeExtensionsFile = {
  schemaVersion: number
  template?: string
  plugins: Array<RuntimeExtensionContribution>
  commands: Array<RuntimeExtensionContribution>
  commandGroups?: Array<RuntimeExtensionCommandGroup>
  scripts: Array<RuntimeExtensionContribution>
}

/** 事件数据 */
interface EventData {
  type: string
  enabled: boolean
  commands: EventCommandList
}

/** 事件指令 */
interface EventCommand {
  id: string
  params: HashMap<any>
}

/** 事件指令列表 */
interface EventCommandList extends Array<EventCommand> {
  path: string
}

/** 加载脚本Promise */
interface LoadingScriptPromise extends Promise<any> {
  meta: ScriptFileMeta
}

/** 脚本封装对象 */
interface ScriptWrap {
  constructor: any,
  parameters: Array<ScriptParameter>
}

/** 脚本参数 */
interface ScriptParameter {
  key: string
  type: string
  value: any
  options?: Array<boolean | number | string>
}

/** 全局存档数据 */
type GlobalSaveData = {
  language: string
  canvasWidth: number
  canvasHeight: number
  sceneScale: number
  uiScale: number
  variables: AttributeMap
}

type PluginSaveData = HashMap<AttributeMap>

type GameSaveData = {
  playTime: number
  actors: Array<ActorSaveData>
  party: PartySaveData
  team: TeamSaveData
  scene: SceneManagerSaveData
  camera: CameraSaveData
  variables: AttributeMap
  selfVariables: AttributeMap
  plugins: PluginSaveData
}

/** 定义存档数据 */
type PluginSaveDefine = (key: string, value: AttributeValue) => void

/** 存档元数据 */
type SaveMeta = {
  index: number
  name: string
  data: AttributeMap
}

/** 全局事件群组映射表 */
type GlobalEventGroupMap = {
  common: Array<CommandFunctionList>
  autorun: Array<CommandFunctionList>
  keydown: Array<CommandFunctionList>
  keyup: Array<CommandFunctionList>
  mousedown: Array<CommandFunctionList>
  mouseup: Array<CommandFunctionList>
  mousemove: Array<CommandFunctionList>
  doubleclick: Array<CommandFunctionList>
  wheel: Array<CommandFunctionList>
  touchstart: Array<CommandFunctionList>
  touchmove: Array<CommandFunctionList>
  touchend: Array<CommandFunctionList>
  gamepadbuttonpress: Array<CommandFunctionList>
  gamepadbuttonrelease: Array<CommandFunctionList>
  gamepadleftstickchange: Array<CommandFunctionList>
  gamepadrightstickchange: Array<CommandFunctionList>
  equipmentgain: Array<CommandFunctionList>
  itemgain: Array<CommandFunctionList>
  moneygain: Array<CommandFunctionList>
  startup: Array<CommandFunctionList>
  createscene: Array<CommandFunctionList>
  loadscene: Array<CommandFunctionList>
  loadsave: Array<CommandFunctionList>
  showtext: Array<CommandFunctionList>
  showchoices: Array<CommandFunctionList>
  preload: Array<CommandFunctionList>
  [key: string]: Array<CommandFunctionList> | undefined
}

/** 全局事件注册对象 */
type GlobalEventRegisterObject = {
  type: GlobalEventType
  commandList: CommandFunctionList
}

/** 全局事件类型 */
type GlobalEventType = keyof GlobalEventGroupMap

/** 全局事件返回类型 */
type GlobalEventReturnType = 'none' | 'boolean' | 'number' | 'string' | 'object' | 'actor' | 'skill' | 'state' | 'equipment' | 'item' | 'trigger' | 'light' | 'element'

/** 全局事件参数 */
type GlobalEventParameter = {
  type: 'boolean' | 'number' | 'string' | 'object' | 'actor' | 'skill' | 'state' | 'equipment' | 'item' | 'trigger' | 'light' | 'element'
  key: string
  note: string
}

/** 全局事件实参 */
type GlobalEventArgument =
| {type: 'boolean', key: string, value: boolean}
| {type: 'number', key: string, value: number | VariableGetter}
| {type: 'string', key: string, value: string | VariableGetter}
| {type: 'object', key: string, value: VariableGetter}
| {type: 'actor', key: string, value: ActorGetter}
| {type: 'skill', key: string, value: SkillGetter}
| {type: 'state', key: string, value: StateGetter}
| {type: 'equipment', key: string, value: EquipmentGetter}
| {type: 'item', key: string, value: ItemGetter}
| {type: 'trigger', key: string, value: TriggerGetter}
| {type: 'light', key: string, value: LightGetter}
| {type: 'element', key: string, value: ElementGetter}

/** 全局事件返回值读取器 */
type GlobalEventResultGetter =
| {type: 'none', value: void}
| {type: 'boolean', value: boolean}
| {type: 'number', value: number | VariableGetter}
| {type: 'string', value: string | VariableGetter}
| {type: 'object', value: VariableGetter}
| {type: 'actor', value: ActorGetter}
| {type: 'skill', value: SkillGetter}
| {type: 'state', value: StateGetter}
| {type: 'equipment', value: EquipmentGetter}
| {type: 'item', value: ItemGetter}
| {type: 'trigger', value: TriggerGetter}
| {type: 'light', value: LightGetter}
| {type: 'element', value: ElementGetter}

/** 全局事件返回值写入器 */
type GlobalEventResultSetter =
| {type: 'none', variable: void}
| {type: 'boolean', variable: VariableGetter}
| {type: 'number', variable: VariableGetter}
| {type: 'string', variable: VariableGetter}
| {type: 'object', variable: VariableGetter}
| {type: 'actor', variable: VariableGetter}
| {type: 'skill', variable: VariableGetter}
| {type: 'state', variable: VariableGetter}
| {type: 'equipment', variable: VariableGetter}
| {type: 'item', variable: VariableGetter}
| {type: 'trigger', variable: VariableGetter}
| {type: 'light', variable: VariableGetter}
| {type: 'element', variable: VariableGetter}

/** 游戏事件侦听器映射表 */
type GameEventListenersMap = {
  ready: Array<EventCallback>
  reset: Array<EventCallback>
  quit: Array<EventCallback>
}

/** 游戏事件类型 */
type GameEventType = keyof GameEventListenersMap

/** 脚本方法封装对象 */
type ScriptMethodWrap = {
  scriptInstance: HashMap<Function>
  methodName: string
}

/** 全局事件选项 */
type GlobalEventOptions = {
  /** 发送优先还是非优先事件(缺省表示任意) */
  priority?: boolean
  /** 脚本方法传递参数 */
  argument?: any
  /** 指令事件传递属性 */
  properties?: HashMap<any>
}

/** 脚本父节点 */
type ScriptParentNode = {
  updaters?: UpdaterList
  script: ScriptManager
}
interface Flow {
  /**
   * 显示文本(异步)
   * @param content 文本内容
   */
  showText(content: string): Promise<void>
  /**
   * 显示文本(异步)
   * @param target 目标角色
   * @param content 文本内容
   */
  showText(target: Actor, content: string): Promise<void>
  /**
   * 显示文本(异步)
   * @param parameters 参数
   * @param content 文本内容
   */
  showText(parameters: string, content: string): Promise<void>
  /**
   * 显示文本(异步)
   * @param target 目标角色
   * @param parameters 参数
   * @param content 文本内容
   */
  showText(target: Actor, parameters: string, content: string): Promise<void>
  /**
   * 显示选项(异步)
   * @param choices [选项内容, 回调函数, ...]交替类型列表
   */
  showChoices(...contentCallbackAlternating: Array<string | FlowChoiceFunction>): Promise<void>
  /**
   * 显示选项(异步)
   * @param parameters 选项参数
   * @param choices [选项内容, 回调函数, ...]交替类型列表
   */
  showChoices(parameters: string, ...contentCallbackAlternating: Array<string | FlowChoiceFunction>): Promise<void>
}

/** 流程控制选项 */
type FlowChoiceFunction = () => void | Promise<void>
/** 输入事件侦听器映射表 */
type InputEventListenersMap = {
  keydown: Array<EventCallback>
  keyup: Array<EventCallback>
  mousedown: Array<EventCallback>
  mousedownLB: Array<EventCallback>
  mousedownRB: Array<EventCallback>
  mouseup: Array<EventCallback>
  mouseupLB: Array<EventCallback>
  mouseupRB: Array<EventCallback>
  mousemove: Array<EventCallback>
  mouseleave: Array<EventCallback>
  doubleclick: Array<EventCallback>
  wheel: Array<EventCallback>
  touchstart: Array<EventCallback>
  touchmove: Array<EventCallback>
  touchend: Array<EventCallback>
  scenemousemove: Array<EventCallback>
  gamepadbuttonpress: Array<EventCallback>
  gamepadbuttonrelease: Array<EventCallback>
  gamepadleftstickchange: Array<EventCallback>
  gamepadrightstickchange: Array<EventCallback>
}

/** 输入事件类型 */
type InputEventType = keyof InputEventListenersMap

/** 输入脚本事件 */
type InputScriptEvent = ScriptKeyboardEvent | ScriptMouseEvent | ScriptWheelEvent | ScriptTouchEvent | ScriptGamepadEvent | ScriptInputEvent

/** 控制器按钮{索引:名称}映射表 */
type ControllerButtonNameMap = {
  0: 'A'
  1: 'B'
  2: 'X'
  3: 'Y'
  4: 'LB'
  5: 'RB'
  6: 'LT'
  7: 'RT'
  8: 'View'
  9: 'Menu'
  10: 'LS'
  11: 'RS'
  12: 'Up'
  13: 'Down'
  14: 'Left'
  15: 'Right'
}

/** 控制器按钮码 */
type ControllerButtonCode = keyof ControllerButtonNameMap

/** 控制器按钮{名称:状态}映射表 */
type ControllerButtonStateMap = {
  A: boolean
  B: boolean
  X: boolean
  Y: boolean
  LB: boolean
  RB: boolean
  LT: boolean
  RT: boolean
  View: boolean
  Menu: boolean
  LS: boolean
  RS: boolean
  Up: boolean
  Down: boolean
  Left: boolean
  Right: boolean
  LeftStickAngle: number
  LeftStickMagnitude: number
  RightStickAngle: number
  RightStickMagnitude: number
}

/** 控制器按钮名称 */
type ControllerButtonName = keyof ControllerButtonStateMap
/** 键盘按键名称 */
type KeyboardKeyName =
| 'Escape'
| 'Digit1'
| 'Digit2'
| 'Digit3'
| 'Digit4'
| 'Digit5'
| 'Digit6'
| 'Digit7'
| 'Digit8'
| 'Digit9'
| 'Digit0'
| 'Minus'
| 'Equal'
| 'Backspace'
| 'Tab'
| 'KeyQ'
| 'KeyW'
| 'KeyE'
| 'KeyR'
| 'KeyT'
| 'KeyY'
| 'KeyU'
| 'KeyU'
| 'KeyO'
| 'KeyP'
| 'BracketLeft'
| 'BracketRight'
| 'Enter'
| 'ControlLeft'
| 'KeyA'
| 'KeyS'
| 'KeyD'
| 'KeyF'
| 'KeyG'
| 'KeyH'
| 'KeyJ'
| 'KeyK'
| 'KeyL'
| 'Semicolon'
| 'Quote'
| 'Backquote'
| 'ShiftLeft'
| 'Backslash'
| 'KeyZ'
| 'KeyX'
| 'KeyC'
| 'KeyV'
| 'KeyB'
| 'KeyN'
| 'KeyM'
| 'Comma'
| 'Period'
| 'Slash'
| 'ShiftRight'
| 'NumpadMultiply'
| 'AltLeft'
| 'Space'
| 'CapsLock'
| 'F1'
| 'F2'
| 'F3'
| 'F4'
| 'F5'
| 'F6'
| 'F7'
| 'F8'
| 'F9'
| 'F10'
| 'Pause'
| 'ScrollLock'
| 'ScrollLock'
| 'ScrollLock'
| 'Numpad9'
| 'NumpadSubtract'
| 'Numpad4'
| 'Numpad5'
| 'Numpad6'
| 'NumpadAdd'
| 'Numpad1'
| 'Numpad2'
| 'Numpad3'
| 'Numpad0'
| 'NumpadDecimal'
| 'F11'
| 'F12'
| 'NumpadEnter'
| 'ControlRight'
| 'NumpadDivide'
| 'PrintScreen'
| 'AltRight'
| 'NumLock'
| 'Pause'
| 'Home'
| 'ArrowUp'
| 'PageUp'
| 'ArrowLeft'
| 'ArrowRight'
| 'End'
| 'ArrowDown'
| 'PageDown'
| 'Insert'
| 'Delete'
| 'MetaLeft'
| 'MetaRight'
/** 全局变量 */
interface Window {
  decrypt(buffer: ArrayBuffer): ArrayBuffer
}

interface Blob {
  url: string
}

/** 文件描述器 */
type FileDescriptor = {
  type: string
  path?: string
  guid?: string
  sync?: boolean
}
/** 本地化文件 */
type LocalizationFile = {
  list: LocalizationTextList
}

/** 本地化文本列表 */
type LocalizationTextList = Array<LocalizationTextFolder | LocalizationTextItem>

/** 本地化文本文件夹 */
type LocalizationTextFolder = {
  class: 'folder'
  name: string
  expanded: boolean
  children: Array<LocalizationTextFolder | LocalizationTextItem>
}

/** 本地化文本对象 */
type LocalizationTextItem = {
  id: string
  name: string
  contents: HashMap<string | (() => string)> //*
}

/** 本地化文本映射表 */
type LocalizationTextMap = HashMap<LocalizationTextItem>
/** 粒子文件数据 */
type ParticleFile = {
  id: string //+
  path: string //+
  layers: Array<ParticleLayerData>
}

/** 粒子图层数据 */
type ParticleLayerData = {
  class: 'particle'
  name: string
  hidden: boolean
  area: ParticleEmissionArea
  count: number
  delay: number
  interval: number
  lifetime: number
  lifetimeDev: number
  fadeout: number
  anchor: {
    x: ParticleParameter
    y: ParticleParameter
    speedX: ParticleParameter
    speedY: ParticleParameter
  }
  movement: {
    angle: ParticleParameter
    speed: ParticleParameter
    accelAngle: ParticleParameter
    accel: ParticleParameter
  }
  rotation: {
    angle: ParticleParameter
    speed: ParticleParameter
    accel: ParticleParameter
  }
  hRotation: {
    radius: ParticleParameter
    expansionSpeed: ParticleParameter
    expansionAccel: ParticleParameter
    angle: ParticleParameter
    angularSpeed: ParticleParameter
    angularAccel: ParticleParameter
  }
  scale: {
    factor: ParticleParameter
    speed: ParticleParameter
    accel: ParticleParameter
  }
  image: string
  blend: BlendingMode
  light: ParticleLightSamplingMode
  sort: ParticleSortMode
  sprite: ParticleSprite
  color: ParticleColor
}

/** 粒子发射区域 */
type ParticleEmissionArea = ParticleEmissionAreaPoint | ParticleEmissionAreaRectangle | ParticleEmissionAreaCircle | ParticleEmissionAreaEdge

/** 粒子发射区域 - 点 */
type ParticleEmissionAreaPoint = {
  type: 'point'
  x: number
  y: number
}

/** 粒子发射区域 - 矩形 */
type ParticleEmissionAreaRectangle = {
  type: 'rectangle'
  x: number
  y: number
  width: number
  height: number
}

/** 粒子发射区域 - 圆形 */
type ParticleEmissionAreaCircle = {
  type: 'circle'
  x: number
  y: number
  radius: number
}

/** 粒子发射区域 - 屏幕边缘 */
type ParticleEmissionAreaEdge = {
  type: 'edge'
}

/** 粒子参数 */
type ParticleParameter = [std: number, dev: number]

/** 粒子光线采样模式映射表 */
type ParticleLightSamplingModes = {raw: 0, global: 1, ambient: 2}

/** 粒子光线采样模式 */
type ParticleLightSamplingMode = 'raw' | 'global' | 'ambient'

/** 粒子排序模式 */
type ParticleSortMode = 'youngest-in-front' | 'oldest-in-front' | 'by-scale-factor'

/** 粒子精灵图 */
type ParticleSprite = {
  mode: string
  hframes: number
  vframes: number
  interval: number
}

/** 粒子颜色模式 */
type ParticleColor = ParticleColorFixed | ParticleColorRandom | ParticleColorEasing | ParticleColorTexture

/** 粒子颜色 - 固定 */
type ParticleColorFixed = {
  mode: 'fixed'
  rgba: ColorArray
}

/** 粒子颜色 - 随机 */
type ParticleColorRandom = {
  mode: 'random'
  min: ColorArray
  max: ColorArray
}

/** 粒子颜色 - 过渡 */
type ParticleColorEasing = {
  mode: 'easing'
  easingId: string
  startMin: ColorArray
  startMax: ColorArray
  endMin: ColorArray
  endMax: ColorArray
}

/** 粒子颜色 - 纹理采样 */
type ParticleColorTexture = {
  mode: 'texture'
  tint: ImageTint
}
/** 打印机指令 */
type PrinterCommand = {
  string: string
  x: number
  y: number
  font: string
  size: number
  color: string
  effect: TextEffect | null
  image: PrinterImageElement | null
  imageWidth: number
  imageHeight: number
  imageSpacing: number
  horizontalWidth: number
  drawingMethod: (context: PrinterRenderingContext, command: PrinterCommand, text: string) => void
}

/**
 * 自动换行规则  
 * break: 自动换行时强制断开，适用于中文、日语、韩语  
 * keep: 自动换行时保持完整的单词提前换行，适用于英语等
 */
type WordWrap = 'keep' | 'break'

/** 打印机绘制方法映射表 */
type PrinterDrawingMethods = {
  none: 'drawText'
  shadow: 'drawTextWithShadow'
  stroke: 'drawTextWithStroke'
  outline: 'drawTextWithOutline'
}

/** 打印机渲染上下文 */
interface PrinterRenderingContext extends CanvasRenderingContext2D {
  paddingItalic: number
  paddingVertical: number
  size: number
}

/** 打印机字体 */
interface FontFace {
  guid: string
  name: string
}

/** 打印机图像元素 */
interface PrinterImageElement extends ImageElement {
  startX: number
  startY: number
}
/** 场景文件数据 */
type SceneFile = {
  id: string //+
  path: string //+
  width: number
  height: number
  tileWidth: number
  tileHeight: number
  ambient: SceneAmbientLight
  terrains: string
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  objects: SceneObjectDataDirectory
}

/** 场景环境光 */
type SceneAmbientLight = {
  /** 红[0, 255] */
  red: number
  /** 绿[0, 255] */
  green: number
  /** 蓝[0, 255] */
  blue: number
  /** 直射率[0, 1] */
  direct: number
}

/** 场景选择框 */
type SelectionBox = {
  x: number
  y: number
  size: number
  left: number
  right: number
  top: number
  bottom: number
  timestamp: number
  condition: 'select'
  actor?: Actor
}

/** 场景对象 */
type SceneObject =
| Actor
| Trigger
| SceneRegion
| SceneLight
| SceneAnimation
| SceneParticleEmitter
| SceneParallax
| SceneTilemap

/** 预设对象 */
type PresetObject =
| Actor
| SceneRegion
| SceneLight
| SceneAnimation
| SceneParticleEmitter
| SceneParallax
| SceneTilemap

/** 场景对象数据列表 */
type SceneObjectDataDirectory = Array<SceneObjectFolder | SceneObjectData>

/** 场景对象数据 */
type SceneObjectData =
| SceneActorData
| SceneRegionData
| SceneLightData
| SceneAnimationData
| SceneParticleData
| SceneParallaxData
| SceneTilemapData

/** 场景对象文件夹 */
type SceneObjectFolder = {
  class: 'folder'
  name: string
  expanded: boolean
  hidden: boolean
  locked: boolean
  children: SceneObjectDataDirectory
}

/** 场景角色数据 */
type SceneActorData = {
  scene: SceneFile //+
  class: 'actor'
  name: string
  type: 'local' | 'global'
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  actorId: string
  teamId: string
  x: number
  y: number
  angle: number
  scale: number
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  data: ActorFile //+
}

/** 场景区域数据 */
type SceneRegionData = {
  scene: SceneFile //+
  class: 'region'
  name: string
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  color: string
  x: number
  y: number
  width: number
  height: number
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 场景光源初始化选项 */
interface LightOptions {
  name?: string
  presetId?: string
  selfVarId?: string
  visible?: boolean
  type?: LightType
  blend?: LightBlendingMode
  x?: number
  y?: number
  range?: number
  intensity?: number
  mask?: string
  anchorX?: number
  anchorY?: number
  width?: number
  height?: number
  angle?: number
  red?: number
  green?: number
  blue?: number
  direct?: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 场景光源数据 */
type SceneLightData = {
  scene: SceneFile //+
  class: 'light'
  name: string
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  type: LightType
  blend: LightBlendingMode
  x: number
  y: number
  range: number
  intensity: number
  mask: string
  anchorX: number
  anchorY: number
  width: number
  height: number
  angle: number
  red: number
  green: number
  blue: number
  direct: number
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  visible?: boolean //+
  selfVarId?: '' //+
}

/** 场景动画数据 */
type SceneAnimationData = {
  scene: SceneFile //+
  class: 'animation'
  name: string
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  animationId: string
  motion: string
  rotatable: boolean
  x: number
  y: number
  angle: number
  scale: number
  speed: number
  opacity: number
  priority: number
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  data: AnimationFile //+
}

/** 场景粒子数据 */
type SceneParticleData = {
  scene: SceneFile //+
  class: 'particle'
  name: string
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  particleId: string
  x: number
  y: number
  angle: number
  scale: number
  speed: number
  opacity: number
  priority: number
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  data: ParticleFile //+
}

/** 场景视差图数据 */
type SceneParallaxData = {
  scene: SceneFile //+
  class: 'parallax'
  name: string
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  image: string
  layer: ParallaxLayer
  order: number
  light: LightSamplingMode
  blend: BlendingMode
  opacity: number
  x: number
  y: number
  scaleX: number
  scaleY: number
  repeatX: number
  repeatY: number
  anchorX: number
  anchorY: number
  offsetX: number
  offsetY: number
  parallaxFactorX: number
  parallaxFactorY: number
  shiftSpeedX: number
  shiftSpeedY: number
  tint: ImageTint
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  visible?: boolean //+
  selfVarId?: string //+
}

/** 场景瓦片地图数据 */
type SceneTilemapData = {
  scene: SceneFile //+
  class: 'tilemap'
  name: string
  enabled: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  tilesetMap: HashMap<string>
  shortcut: number
  layer: TilemapLayer
  order: number
  light: TilemapLightSamplingMode
  blend: BlendingMode
  x: number
  y: number
  width: number
  height: number
  anchorX: number
  anchorY: number
  offsetX: number
  offsetY: number
  parallaxFactorX: number
  parallaxFactorY: number
  opacity: number
  code: string
  conditions: Array<SceneObjectCondition>
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  visible?: boolean //+
  selfVarId?: string //+
  tileStartX?: number //+
  tileStartY?: number //+
  tileEndX?: number //+
  tileEndY?: number //+
}

/** 场景对象条件 */
type SceneObjectCondition =
SceneObjectConditionGlobalBoolean |
SceneObjectConditionGlobalNumber |
SceneObjectConditionGlobalString |
SceneObjectConditionSelfBoolean |
SceneObjectConditionSelfNumber |
SceneObjectConditionSelfString

/** 场景对象条件 - 全局布尔值 */
type SceneObjectConditionGlobalBoolean = {
  type: 'global-boolean'
  key: string
  operation: BooleanLogicOperation
  value: boolean
}

/** 场景对象条件 - 全局数值 */
type SceneObjectConditionGlobalNumber = {
  type: 'global-number'
  key: string
  operation: NumberLogicOperation
  value: number
}

/** 场景对象条件 - 全局字符串 */
type SceneObjectConditionGlobalString = {
  type: 'global-string'
  key: string
  operation: StringLogicOperation
  value: string
}

/** 场景对象条件 - 独立布尔值 */
type SceneObjectConditionSelfBoolean = {
  type: 'self-boolean'
  operation: BooleanLogicOperation
  value: boolean
}

/** 场景对象条件 - 独立数值 */
type SceneObjectConditionSelfNumber = {
  type: 'self-number'
  operation: NumberLogicOperation
  value: number
}

/** 场景对象条件 - 独立字符串 */
type SceneObjectConditionSelfString = {
  type: 'self-string'
  operation: StringLogicOperation
  value: string
}

/** 布尔值操作 */
type BooleanLogicOperation = 'equal' | 'unequal'

/** 数值操作 */
type NumberLogicOperation = 'equal' | 'unequal' | 'greater-or-equal' | 'less-or-equal' | 'greater' | 'less'

/** 字符串操作 */
type StringLogicOperation = 'equal' | 'unequal'

/** 视差图图层 */
type ParallaxLayer = 'background' | 'foreground'

/** 视差图光线采样模式映射表 */
type ParallaxLightSamplingMap = {raw: 0, global: 1, anchor: 2, ambient: 3}

/** 视差图初始化选项 */
interface ParallaxOptions {
  name?: string
  presetId?: string
  selfVarId?: string
  visible?: boolean
  layer?: ParallaxLayer
  order?: number
  light?: LightSamplingMode
  blend?: BlendingMode
  opacity?: number
  x?: number
  y?: number
  scaleX?: number
  scaleY?: number
  repeatX?: number
  repeatY?: number
  anchorX?: number
  anchorY?: number
  offsetX?: number
  offsetY?: number
  parallaxFactorX?: number
  parallaxFactorY?: number
  shiftSpeedX?: number
  shiftSpeedY?: number
  tint?: ImageTint
  image?: string
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 视差图存档数据 */
type ParallaxSaveData = {
  name: string
  entityId: string
  presetId: string
  selfVarId: string
  visible: boolean
  x: number
  y: number
}

/** 地形码 */
type TerrainCode = 0 | 1 | 2

/** 瓦片地图{ID:图块数据}映射表 */
type TilemapTileDataMap = HashMap<null | TilemapNormalTileData | TilemapAutoTileData>

/** 瓦片地图普通图块数据 */
type TilemapNormalTileData = {
  x: number
  y: number
  type: 'normal',
  tileset: NormalTileFile
  terrain: TerrainCode
  tag: number
  priority: number
}

/** 瓦片地图自动图块数据 */
type TilemapAutoTileData = {
  x: number
  y: number
  type: 'auto',
  tileset: AutoTileFile
  terrain: TerrainCode
  tag: number
  priority: number
  autoTile: AutoTileData
  template: AutoTileTemplate
}

/** 瓦片地图图像数据映射表 */
type TilemapImageDataMap = HashMap<null | Float32Array>

/** 视差图图层 */
type TilemapLayer = 'background' | 'foreground' | 'object'

/** 瓦片地图光线采样模式映射表 */
type TilemapLightSamplingMap = {raw: 0, global: 1, ambient: 2}

/** 瓦片地图光线采样模式 */
type TilemapLightSamplingMode = 'raw' | 'global' | 'ambient'

/** 瓦片地图初始化选项 */
interface TilemapOptions {
  name?: string
  presetId?: string
  selfVarId?: string
  visible?: boolean
  layer?: TilemapLayer
  order?: number
  light?: TilemapLightSamplingMode
  blend?: BlendingMode
  x?: number
  y?: number
  code?: string
  width?: number
  height?: number
  anchorX?: number
  anchorY?: number
  offsetX?: number
  offsetY?: number
  parallaxFactorX?: number
  parallaxFactorY?: number
  opacity?: number
  tileStartX?: number
  tileStartY?: number
  tileEndX?: number
  tileEndY?: number
  tilesetMap?: HashMap<string>
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 瓦片地图存档数据 */
type TilemapSaveData = {
  name: string
  entityId: string
  presetId: string
  selfVarId: string
  visible: boolean
  x: number
  y: number
  tileStartX: number
  tileStartY: number
  tileEndX: number
  tileEndY: number
  tilesetMap: HashMap<string>
  code: string
}

/** 场景分区的对象 */
type ObjectInCell = {
  x: number
  y: number
  cellId: number
}

/** 场景角色存档数据 */
type SceneActorSaveData = ActorSaveData | {globalId: string}

/** 动画初始化选项 */
interface AnimationOptions {
  name?: string
  presetId?: string
  selfVarId?: string
  visible?: boolean
  rotatable?: boolean
  x?: number
  y?: number
  scale?: number
  speed?: number
  opacity?: number
  priority?: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 动画存档数据 */
type AnimationSaveData = {
  name: string
  entityId: string
  presetId: string
  selfVarId: string
  visible: boolean
  motion: string
  rotatable: boolean
  x: number
  y: number
  angle: number
  scale: number
  speed: number
  opacity: number
  priority: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 区域初始化选项 */
interface RegionOptions {
  name?: string
  presetId?: string
  selfVarId?: string
  x?: number
  y?: number
  width?: number
  height?: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 区域存档数据 */
type RegionSaveData = {
  name: string
  entityId: string
  presetId: string
  selfVarId: string
  x: number
  y: number
  width: number
  height: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 光源类型 */
type LightType = 'point' | 'area'

/** 光源存档数据 */
type LightSaveData = LightSaveDataPoint | LightSaveDataArea

/** 光源存档数据 - 点光 */
type LightSaveDataPoint = {
  name: string
  presetId: string
  selfVarId: string
  visible: boolean
  type: LightType
  blend: LightBlendingMode
  x: number
  y: number
  range: number
  intensity: number
  red: number
  green: number
  blue: number
  direct: number
  events?: HashMap<CommandFunctionList> //+
  scripts?: Array<ScriptData> //+
}

/** 光源存档数据 - 区域光 */
type LightSaveDataArea = {
  name: string
  presetId: string
  selfVarId: string
  visible: boolean
  type: LightType
  blend: LightBlendingMode
  x: number
  y: number
  mask: string
  anchorX: number
  anchorY: number
  width: number
  height: number
  angle: number
  red: number
  green: number
  blue: number
  direct: number
  events?: HashMap<CommandFunctionList> //+
  scripts?: Array<ScriptData> //+
}

/** 光源移动选项 */
type LightMoveOptions = {
  x?: number
  y?: number
  red?: number
  green?: number
  blue?: number
  range?: number
  intensity?: number
  anchorX?: number
  anchorY?: number
  width?: number
  height?: number
  angle?: number
}

/** 光源属性过滤器集合 */
type LightPropertyFilters = {
  point: {
    x: true
    y: true
    red: true
    green: true
    blue: true
    range: true
    intensity: true
  }
  area: {
    x: true
    y: true
    red: true
    green: true
    blue: true
    anchorX: true
    anchorY: true
    width: true
    height: true
    angle: true
  }
}

/** 粒子发射器初始化选项 */
interface ParticleEmitterOptions {
  name?: string
  presetId?: string
  selfVarId?: string
  visible?: boolean
  x?: number
  y?: number
  angle?: number
  scale?: number
  speed?: number
  opacity?: number
  priority?: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 粒子发射器存档数据 */
type ParticleEmitterSaveData = {
  name: string
  entityId: string
  presetId: string
  selfVarId: string
  visible: boolean
  x: number
  y: number
  angle: number
  scale: number
  speed: number
  opacity: number
  priority: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
}

/** 场景管理器存档数据 */
type SceneManagerSaveData = {
  active: number
  contexts: Array<SceneSaveData>
}

/** 场景初始化选项 */
interface SceneOptions {
  id?: string
  width?: number
  height?: number
  ambient?: SceneAmbientLight
  terrains?: string
  tileWidth?: number
  tileHeight?: number
  events?: HashMap<CommandFunctionList>
  scripts?: Array<ScriptData>
  objects?: SceneObjectDataDirectory
}

/** 场景存档数据 */
type SceneSaveData = {
  id: string
  subscenes: Array<string>
  subdata?: Array<SceneFile>
  index: number
  width: number
  height: number
  ambient: SceneAmbientLight
  terrains: string
  actors: Array<SceneActorSaveData>
  animations: Array<AnimationSaveData>
  emitters: Array<ParticleEmitterSaveData>
  regions: Array<RegionSaveData>
  lights: Array<LightSaveData>
  parallaxes: Array<ParallaxSaveData | TilemapSaveData>
}

/** 移动路径 */
interface MovementPath extends Float64Array {
  index: number
}

/** 场景光源群组映射表 */
interface SceneLightGroupMap extends Array<Array<SceneLight>> {
  max: Array<SceneLight>
  screen: Array<SceneLight>
  additive: Array<SceneLight>
  subtract: Array<SceneLight>
}

/** 实体对象 */
interface EntityObject {
  entityId: string
  presetId: string
  name: string
}
/** 运行时扩展脚本实现 */
interface RuntimeScriptImplementation {
  setup?(this: any, owner: any): void
  [key: string]: any
}

/** 运行时扩展上下文 */
interface RuntimePluginContext {
  readonly name: string
  readonly owner: any
  register<T extends RuntimeScriptImplementation>(point: 'script', implementation: T): void
}

/** 运行时扩展定义 */
interface RuntimePluginDefinition {
  name: string
  activate(ctx: RuntimePluginContext): void
  deactivate?(): void
  readonly __yamiRuntimePlugin?: true
}

declare function definePlugin(definition: RuntimePluginDefinition): RuntimePluginDefinition

/** 脚本实现 */
type Script<T> = 1 extends 0 ? 0
: T extends PluginScriptKind ? YamiPluginScript
: T extends GlobalScriptKind ? YamiEventScript
: T extends Command ? YamiCommandScript
: T extends Scene ? YamiSceneScript
: T extends Actor ? YamiActorScript
: T extends SceneRegion ? YamiRegionScript
: T extends SceneLight ? YamiLightScript
: T extends SceneAnimation ? YamiAnimationScript
: T extends SceneParticleEmitter ? YamiParticleEmitterScript
: T extends SceneParallax ? YamiParallaxScript
: T extends SceneTilemap ? YamiTilemapScript
: T extends Trigger ? YamiTriggerScript
: T extends Skill ? YamiSkillScript
: T extends State ? YamiStateScript
: T extends Equipment ? YamiEquipmentScript
: T extends Item ? YamiItemScript
: T extends TextBoxElement ? YamiTextBoxElementScript
: T extends ButtonElement ? YamiButtonElementScript
: T extends AnimationElement ? YamiAnimationElementScript
: T extends VideoElement ? YamiVideoElementScript
: T extends
| ImageElement
| TextElement
| DialogBoxElement
| ProgressBarElement
| ButtonElement
| VideoElement
| WindowElement
| ContainerElement
? YamiUIElementScript<T>
: YamiComponentScript<T>

/** 插件脚本 */
type PluginScriptKind = 0
/** 指令脚本 */
type Command = 1
/** 全局事件脚本 */
type GlobalScriptKind = 2
/** 场景脚本 */
type Scene = 3

/** 插件脚本接口 */
interface YamiPluginScript {
  /**
   * 准备就绪后触发
   */
  onStart?(): void
  /**
   * 加载存档时触发
   */
  onBeforeLoad?(data: GameSaveData, define: PluginSaveDefine): GameSaveData | void
  /**
   * 保存存档时触发
   */
  onBeforeSave?(data: GameSaveData, define: PluginSaveDefine): GameSaveData | void
}

/** 事件脚本接口 */
interface YamiEventScript extends YamiPluginScript {
  /**
   * 键盘按下时触发
   * @param event 键盘事件
   */
  onKeyDown?(event: ScriptKeyboardEvent): void
  /**
   * 键盘弹起时触发
   * @param event 键盘事件
   */
  onKeyUp?(event: ScriptKeyboardEvent): void
  /**
   * 鼠标按下时触发
   * @param event 鼠标事件
   */
  onMouseDown?(event: ScriptMouseEvent): void
  /**
   * 鼠标弹起时触发
   * @param event 鼠标事件
   */
  onMouseUp?(event: ScriptMouseEvent): void
  /**
   * 鼠标移动时触发
   * @param event 鼠标事件
   */
  onMouseMove?(event: ScriptMouseEvent): void
  /**
   * 鼠标双击时触发
   * @param event 鼠标事件
   */
  onDoubleClick?(event: ScriptMouseEvent): void
  /**
   * 鼠标滚轮滑动时触发
   * @param event 滚轮事件
   */
  onWheel?(event: ScriptWheelEvent): void
  /**
   * 触摸开始时触发
   * @param event 触摸事件
   */
  onTouchStart?(event: ScriptTouchEvent): void
  /**
   * 触摸移动时触发
   * @param event 触摸事件
   */
  onTouchMove?(event: ScriptTouchEvent): void
  /**
   * 触摸结束时触发
   * @param event 触摸事件
   */
  onTouchEnd?(event: ScriptTouchEvent): void
  /**
   * 手柄按钮按下时触发
   * @param event 手柄事件
   */
  onGamepadButtonPress?(event: ScriptGamepadEvent): void
  /**
   * 手柄按钮弹起时触发
   * @param event 手柄事件
   */
  onGamepadButtonRelease?(event: ScriptGamepadEvent): void
  /**
   * 手柄左摇杆改变时触发
   * @param event 手柄事件
   */
  onGamepadLeftStickChange?(event: ScriptGamepadEvent): void
  /**
   * 手柄右摇杆改变时触发
   * @param event 手柄事件
   */
  onGamepadRightStickChange?(event: ScriptGamepadEvent): void
  /**
   * 启动游戏时触发
   */
  onStartup?(): void
  /**
   * 创建场景时触发
   */
  onSceneCreate?(): void
  /**
   * 加载场景时触发
   */
  onSceneLoad?(): void
  /**
   * 加载存档时触发
   */
  onSaveLoad?(): void
  /**
   * 预加载时触发
   */
  onPreload?(): void
}

/** 指令脚本接口 */
interface YamiCommandScript {
  /**
   * 准备就绪后触发
   */
  onStart?(): void
  /**
   * 调用指令时触发
   * @param event 事件处理器
   */
  call(event: EventHandler): void
}

/** 通用脚本接口 */
interface YamiCommonScript<T> {
  [key: string]: any
  /**
   * 添加脚本时触发
   * @param target 目标对象
   */
  onScriptAdd?(target: T): void
  /**
   * 移除脚本时触发
   * @param target 目标对象
   */
  onScriptRemove?(target: T): void
}

/** 更新脚本接口 */
interface YamiUpdateScript {
  /**
   * 更新事件(每个游戏循环执行一次)
   * @param deltaTime 增量时间(毫秒)
   */
  update?(deltaTime: number): void
}

/** 组件脚本接口 */
interface YamiComponentScript<T> extends YamiCommonScript<T>, YamiUpdateScript {
  /**
   * 创建对象时触发
   * @param target 目标对象
   */
  onCreate?(target: T): void
  /**
   * 准备就绪后触发
   * @param target 目标对象
   */
  onStart?(target: T): void
  /**
   * 对象销毁后触发
   * @param target 目标对象
   */
  onDestroy?(target: T): void
}

/** 场景脚本接口 */
interface YamiSceneScript extends YamiComponentScript<SceneContext> {
  /**
   * @param scene 场景
   */
  onScriptAdd?(scene: SceneContext): void
  /**
   * @param scene 场景
   */
  onScriptRemove?(scene: SceneContext): void
  /**
   * @param scene 场景
   */
  onCreate?(scene: SceneContext): void
  /**
   * @param scene 场景
   */
  /**
   * 加载场景时触发
   * @param scene 场景
   */
  onLoad?(scene: SceneContext): void
  /**
   * @param scene 场景
   */
  onStart?(scene: SceneContext): void
  /**
   * @param scene 场景
   */
  onDestroy?(scene: SceneContext): void
}

/** 角色脚本接口 */
interface YamiActorScript extends YamiComponentScript<Actor> {
  /**
   * @param actor 角色
   */
  onScriptAdd?(actor: Actor): void
  /**
   * @param actor 角色
   */
  onScriptRemove?(actor: Actor): void
  /**
   * @param actor 角色
   */
  onCreate?(actor: Actor): void
  /**
   * @param actor 角色
   */
  onStart?(actor: Actor): void
  /**
   * @param actor 角色
   */
  onDestroy?(actor: Actor): void
  /**
   * 与其他角色碰撞时触发
   * @param event 碰撞事件
   */
  onCollision?(event: ScriptCollisionEvent): void
  /**
   * 被触发器击中时触发
   * @param event 触发器击中事件
   */
  onHitTrigger?(event: ScriptTriggerHitEvent): void
  /**
   * 鼠标按下时触发
   * @param event 鼠标事件
   */
  onMouseDown?(event: ScriptMouseEvent): void
  /**
   * 鼠标左键按下时触发
   * @param event 鼠标事件
   */
  onMouseDownLB?(event: ScriptMouseEvent): void
  /**
   * 鼠标右键按下时触发
   * @param event 鼠标事件
   */
  onMouseDownRB?(event: ScriptMouseEvent): void
  /**
   * 鼠标弹起时触发
   * @param event 鼠标事件
   */
  onMouseUp?(event: ScriptMouseEvent): void
  /**
   * 鼠标左键弹起时触发
   * @param event 鼠标事件
   */
  onMouseUpLB?(event: ScriptMouseEvent): void
  /**
   * 鼠标右键弹起时触发
   * @param event 鼠标事件
   */
  onMouseUpRB?(event: ScriptMouseEvent): void
  /**
   * 鼠标移动时触发
   * @param event 鼠标事件
   */
  onMouseMove?(event: ScriptMouseEvent): void
  /**
   * 鼠标进入时触发
   * @param event 鼠标事件
   */
  onMouseEnter?(event: ScriptMouseEvent): void
  /**
   * 鼠标离开时触发
   * @param event 鼠标事件
   */
  onMouseLeave?(event: ScriptMouseEvent): void
  /**
   * 鼠标点击时触发
   * @param event 鼠标事件
   */
  onClick?(event: ScriptMouseEvent): void
  /**
   * 鼠标双击时触发
   * @param event 鼠标事件
   */
  onDoubleClick?(event: ScriptMouseEvent): void
}

/** 区域脚本接口 */
interface YamiRegionScript extends YamiComponentScript<SceneRegion> {
  /**
   * @param region 区域
   */
  onScriptAdd?(region: SceneRegion): void
  /**
   * @param region 区域
   */
  onScriptRemove?(region: SceneRegion): void
  /**
   * @param region 区域
   */
  onCreate?(region: SceneRegion): void
  /**
   * @param region 区域
   */
  onStart?(region: SceneRegion): void
  /**
   * @param region 区域
   */
  onDestroy?(region: SceneRegion): void
  /**
   * 玩家角色进入区域时触发
   * @param event 碰撞事件
   */
  onPlayerEnter?(event: ScriptRegionEvent): void
  /**
   * 玩家角色离开区域时触发
   * @param event 触发器击中事件
   */
  onPlayerLeave?(event: ScriptRegionEvent): void
  /**
   * 任意角色进入区域时触发
   * @param event 碰撞事件
   */
  onActorEnter?(event: ScriptRegionEvent): void
  /**
   * 任意角色离开区域时触发
   * @param event 触发器击中事件
   */
  onActorLeave?(event: ScriptRegionEvent): void
}

/** 光源脚本接口 */
interface YamiLightScript extends YamiComponentScript<SceneLight> {
  /**
   * @param light 光源
   */
  onScriptAdd?(light: SceneLight): void
  /**
   * @param light 光源
   */
  onScriptRemove?(light: SceneLight): void
  /**
   * @param light 光源
   */
  onCreate?(light: SceneLight): void
  /**
   * @param light 光源
   */
  onStart?(light: SceneLight): void
  /**
   * @param light 光源
   */
  onDestroy?(light: SceneLight): void
}

/** 动画脚本接口 */
interface YamiAnimationScript extends YamiComponentScript<SceneAnimation> {
  /**
   * @param animation 动画
   */
  onScriptAdd?(animation: SceneAnimation): void
  /**
   * @param animation 动画
   */
  onScriptRemove?(animation: SceneAnimation): void
  /**
   * @param animation 动画
   */
  onCreate?(animation: SceneAnimation): void
  /**
   * @param animation 动画
   */
  onStart?(animation: SceneAnimation): void
  /**
   * @param animation 动画
   */
  onDestroy?(animation: SceneAnimation): void
}

/** 粒子发射器脚本接口 */
interface YamiParticleEmitterScript extends YamiComponentScript<SceneParticleEmitter> {
  /**
   * @param emitter 粒子发射器
   */
  onScriptAdd?(emitter: SceneParticleEmitter): void
  /**
   * @param emitter 粒子发射器
   */
  onScriptRemove?(emitter: SceneParticleEmitter): void
  /**
   * @param emitter 粒子发射器
   */
  onCreate?(emitter: SceneParticleEmitter): void
  /**
   * @param emitter 粒子发射器
   */
  onStart?(emitter: SceneParticleEmitter): void
  /**
   * @param emitter 粒子发射器
   */
  onDestroy?(emitter: SceneParticleEmitter): void
}

/** 视差图脚本接口 */
interface YamiParallaxScript extends YamiComponentScript<SceneParallax> {
  /**
   * @param parallax 视差图
   */
  onScriptAdd?(parallax: SceneParallax): void
  /**
   * @param parallax 视差图
   */
  onScriptRemove?(parallax: SceneParallax): void
  /**
   * @param parallax 视差图
   */
  onCreate?(parallax: SceneParallax): void
  /**
   * @param parallax 视差图
   */
  onStart?(parallax: SceneParallax): void
  /**
   * @param parallax 视差图
   */
  onDestroy?(parallax: SceneParallax): void
}

/** 瓦片地图脚本接口 */
interface YamiTilemapScript extends YamiComponentScript<SceneTilemap> {
  /**
   * @param tilemap 瓦片地图
   */
  onScriptAdd?(tilemap: SceneTilemap): void
  /**
   * @param tilemap 瓦片地图
   */
  onScriptRemove?(tilemap: SceneTilemap): void
  /**
   * @param tilemap 瓦片地图
   */
  onCreate?(tilemap: SceneTilemap): void
  /**
   * @param tilemap 瓦片地图
   */
  onStart?(tilemap: SceneTilemap): void
  /**
   * @param tilemap 瓦片地图
   */
  onDestroy?(tilemap: SceneTilemap): void
}

/** 触发器脚本接口 */
interface YamiTriggerScript extends YamiComponentScript<Trigger> {
  /**
   * @param trigger 触发器
   */
  onScriptAdd?(trigger: Trigger): void
  /**
   * @param trigger 触发器
   */
  onScriptRemove?(trigger: Trigger): void
  /**
   * @param trigger 触发器
   */
  onCreate?(trigger: Trigger): void
  /**
   * @param trigger 触发器
   */
  onStart?(trigger: Trigger): void
  /**
   * @param trigger 触发器
   */
  onDestroy?(trigger: Trigger): void
  /**
   * 击中角色时触发
   * @param event 触发器击中事件
   */
  onHitActor?(event: ScriptTriggerHitEvent): void
}

/** 技能脚本接口 */
interface YamiSkillScript extends YamiCommonScript<Skill> {
  /**
   * @param skill 技能
   */
  onScriptAdd?(skill: Skill): void
  /**
   * @param skill 技能
   */
  onScriptRemove?(skill: Skill): void
  /**
   * 施放技能时触发
   * @param skill 技能
   */
  onSkillCast?(skill: Skill): void
  /**
   * 添加技能到角色的技能列表时触发
   * @param skill 技能
   */
  onSkillAdd?(skill: Skill): void
  /**
   * 从角色的技能列表中移除技能时触发
   * @param skill 技能
   */
  onSkillRemove?(skill: Skill): void
}

/** 状态脚本接口 */
interface YamiStateScript extends YamiCommonScript<State>, YamiUpdateScript {
  /**
   * @param state 状态
   */
  onScriptAdd?(state: State): void
  /**
   * @param state 状态
   */
  onScriptRemove?(state: State): void
  /**
   * 添加状态到角色的状态列表时触发
   * @param state 状态
   */
  onStateAdd?(state: State): void
  /**
   * 从角色的状态列表中移除状态时触发
   * @param state 状态
   */
  onStateRemove?(state: State): void
}

/** 装备脚本接口 */
interface YamiEquipmentScript extends YamiCommonScript<Equipment> {
  /**
   * @param equipment 装备
   */
  onScriptAdd?(equipment: Equipment): void
  /**
   * @param equipment 装备
   */
  onScriptRemove?(equipment: Equipment): void
  /**
   * 创建对象时触发
   * @param equipment 装备
   */
  onCreate?(equipment: Equipment): void
  /**
   * 添加装备到角色的装备槽时触发
   * @param equipment 装备
   */
  onEquipmentAdd?(equipment: Equipment): void
  /**
   * 从角色的装备槽中移除装备时触发
   * @param equipment 装备
   */
  onEquipmentRemove?(equipment: Equipment): void
}

/** 物品脚本接口 */
interface YamiItemScript extends YamiCommonScript<Item> {
  /**
   * @param item 物品
   */
  onScriptAdd?(item: Item): void
  /**
   * @param item 物品
   */
  onScriptRemove?(item: Item): void
  /**
   * 创建对象时触发
   * @param item 物品
   */
  onCreate?(item: Item): void
  /**
   * 使用物品时触发
   * @param item 物品
   */
  onItemUse?(item: Item): void
}

/** 基础元素脚本接口 */
interface YamiUIElementScript<T> extends YamiComponentScript<T> {
  /**
   * @param element 元素
   */
  onScriptAdd?(element: T): void
  /**
   * @param element 元素
   */
  onScriptRemove?(element: T): void
  /**
   * @param element 元素
   */
  onCreate?(element: T): void
  /**
   * @param element 元素
   */
  onStart?(element: T): void
  /**
   * @param element 元素
   */
  onDestroy?(element: T): void
  /**
   * 元素获得焦点时触发
   * @param element 元素
   */
  onFocus?(element: T): void
  /**
   * 元素失去焦点时触发
   * @param element 元素
   */
  onBlur?(element: T): void
  /**
   * 键盘按下时触发
   * @param event 键盘事件
   */
  onKeyDown?(event: ScriptKeyboardEvent): void
  /**
   * 键盘弹起时触发
   * @param event 键盘事件
   */
  onKeyUp?(event: ScriptKeyboardEvent): void
  /**
   * 鼠标按下时触发
   * @param event 鼠标事件
   */
  onMouseDown?(event: ScriptMouseEvent): void
  /**
   * 鼠标左键按下时触发
   * @param event 鼠标事件
   */
  onMouseDownLB?(event: ScriptMouseEvent): void
  /**
   * 鼠标右键按下时触发
   * @param event 鼠标事件
   */
  onMouseDownRB?(event: ScriptMouseEvent): void
  /**
   * 鼠标弹起时触发
   * @param event 鼠标事件
   */
  onMouseUp?(event: ScriptMouseEvent): void
  /**
   * 鼠标左键弹起时触发
   * @param event 鼠标事件
   */
  onMouseUpLB?(event: ScriptMouseEvent): void
  /**
   * 鼠标右键弹起时触发
   * @param event 鼠标事件
   */
  onMouseUpRB?(event: ScriptMouseEvent): void
  /**
   * 鼠标移动时触发
   * @param event 鼠标事件
   */
  onMouseMove?(event: ScriptMouseEvent): void
  /**
   * 鼠标进入时触发
   * @param event 鼠标事件
   */
  onMouseEnter?(event: ScriptMouseEvent): void
  /**
   * 鼠标离开时触发
   * @param event 鼠标事件
   */
  onMouseLeave?(event: ScriptMouseEvent): void
  /**
   * 鼠标点击时触发
   * @param event 鼠标事件
   */
  onClick?(event: ScriptMouseEvent): void
  /**
   * 鼠标双击时触发
   * @param event 鼠标事件
   */
  onDoubleClick?(event: ScriptMouseEvent): void
  /**
   * 鼠标滚轮滑动时触发
   * @param event 滚轮事件
   */
  onWheel?(event: ScriptWheelEvent): void
  /**
   * 触摸开始时触发
   * @param event 触摸事件
   */
  onTouchStart?(event: ScriptTouchEvent): void
  /**
   * 触摸移动时触发
   * @param event 触摸事件
   */
  onTouchMove?(event: ScriptTouchEvent): void
  /**
   * 触摸结束时触发
   * @param event 触摸事件
   */
  onTouchEnd?(event: ScriptTouchEvent): void
  /**
   * 手柄按钮按下时触发
   * @param event 手柄事件
   */
  onGamepadButtonPress?(event: ScriptGamepadEvent): void
  /**
   * 手柄按钮弹起时触发
   * @param event 手柄事件
   */
  onGamepadButtonRelease?(event: ScriptGamepadEvent): void
  /**
   * 手柄左摇杆改变时触发
   * @param event 手柄事件
   */
  onGamepadLeftStickChange?(event: ScriptGamepadEvent): void
  /**
   * 手柄右摇杆改变时触发
   * @param event 手柄事件
   */
  onGamepadRightStickChange?(event: ScriptGamepadEvent): void
}

/** 文本框元素脚本接口 */
interface YamiTextBoxElementScript extends YamiUIElementScript<TextBoxElement> {
  /**
   * 元素输入内容时触发
   * @param event 输入事件
   */
  onInput?(event: ScriptInputEvent): void
}

/** 按钮元素脚本接口 */
interface YamiButtonElementScript extends YamiUIElementScript<ButtonElement> {
  /**
   * 元素被选中时触发
   * @param element 元素
   */
  onSelect?(element: ButtonElement): void
  /**
   * 元素被取消选中时触发
   * @param element 元素
   */
  onDeselect?(element: ButtonElement): void
}

/** 动画元素脚本接口 */
interface YamiAnimationElementScript extends YamiUIElementScript<AnimationElement> {
  /**
   * 动画播放结束时触发
   * @param element 元素
   */
  onEnded?(element: AnimationElement): void
}

/** 视频元素脚本接口 */
interface YamiVideoElementScript extends YamiUIElementScript<VideoElement> {
  /**
   * 视频播放结束时触发
   * @param element 元素
   */
  onEnded?(element: VideoElement): void
}

/** 自动图块模板 */
type AutoTileTemplate = {
  id: string
  name: string
  cover: number
  nodes: Array<{
    rule: number
    frames: Array<number>
  }>
}

/** 图块文件 */
type TileFile = NormalTileFile | AutoTileFile

/** 普通图块文件 */
type NormalTileFile = {
  id: string //+
  path: string //+
  type: 'normal'
  image: string
  width: number
  height: number
  tileWidth: number
  tileHeight: number
  globalOffsetX: number
  globalOffsetY: number
  globalPriority: number
  priorities: Array<number>
  terrains: Array<TerrainCode>
  tags: Array<number>
}

/** 自动图块文件 */
type AutoTileFile = {
  id: string //+
  path: string //+
  type: 'auto'
  width: number
  height: number
  tileWidth: number
  tileHeight: number
  globalOffsetX: number
  globalOffsetY: number
  globalPriority: number
  tiles: Array<AutoTileData | 0>
  priorities: Array<number>
  terrains: Array<TerrainCode>
  tags: Array<number>
}

/** 自动图块数据 */
type AutoTileData = {
  template: string
  image: string
  x: number
  y: number
}
/** 计时器模式(缩放时间|原生时间) */
type TimerMode = 'scaled' | 'raw'

/** 时间管理器过渡数据 */
type TimeTransitionContext = {
  start: number
  end: number
  easing: EasingMap
  elapsed: number
  duration: number
}
/** 触发器文件数据 */
type TriggerFile = {
  id: string //+
  path: string //+
  selector: ActorSelector
  onHitWalls: TriggerOnHitWalls
  onHitActors: TriggerOnHitActors
  hitCount: number
  shape: TriggerShape
  speed: number
  hitMode: TriggerHitMode
  hitInterval: number
  initialDelay: number
  effectiveTime: number
  duration: number
  inherit: string
  parent?: TriggerFile //+
  animationId: string
  motion: string
  priority: number
  offsetY: number
  rotatable: boolean
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
}

/** 角色选择器 */
type ActorSelector = 'enemy' | 'friend' | 'team' | 'team-except-self' | 'any-except-self' | 'any'

/** 触发器击中墙壁选项 */
type TriggerOnHitWalls = 'penetrate' | 'destroy'

/** 触发器击中角色选项 */
type TriggerOnHitActors = 'penetrate' | 'destroy' | 'penetrate-destroy'

/** 触发器形状 */
type TriggerShape = TriggerShapeRectangle | TriggerShapeCircle | TriggerShapeSector

/** 触发器形状 - 矩形 */
type TriggerShapeRectangle = {
  type: 'rectangle'
  width: number
  height: number
  anchor: number
}

/** 触发器形状 - 圆形 */
type TriggerShapeCircle = {
  type: 'circle'
  radius: number
}

/** 触发器形状 - 扇形 */
type TriggerShapeSector = {
  type: 'sector'
  radius: number
  centralAngle: number
}

/** 触发器击中模式 */
type TriggerHitMode = 'once' | 'once-on-overlap' | 'repeat'
/** 界面文件数据 */
type UIFile = {
  id: string //+
  path: string //+
  width: number
  height: number
  nodes: Array<UIElementData>
}

/** 混合模式选项 */
type BlendingMode = 'normal' | 'screen' | 'additive' | 'subtract' | 'max' | 'copy'

/** 光源混合模式选项 */
type LightBlendingMode = 'screen' | 'additive' | 'subtract' | 'max'

/** 指针事件选项 */
type PointerEvents = 'enabled' | 'disabled' | 'skipped'

/** 元素变换对象的键 */
type TransformKey = keyof TransformData

/** 元素变换数据 */
type TransformData = {
  anchorX: number
  anchorY: number
  x: number
  x2: number
  y: number
  y2: number
  width: number
  width2: number
  height: number
  height2: number
  rotation: number
  scaleX: number
  scaleY: number
  skewX: number
  skewY: number
  opacity: number
}

/** 元素变换对象选项 */
type TransformOptions = {
  anchorX?: number
  anchorY?: number
  x?: number
  x2?: number
  y?: number
  y2?: number
  width?: number
  width2?: number
  height?: number
  height2?: number
  rotation?: number
  scaleX?: number
  scaleY?: number
  skewX?: number
  skewY?: number
  opacity?: number
}

/** 界面元素数据 */
type UIElementData =
| ImageElementData
| TextElementData
| TextBoxElementData
| DialogBoxElementData
| ProgressBarElementData
| ButtonElementData
| AnimationElementData
| VideoElementData
| WindowElementData
| ContainerElementData

/** 图像元素数据 */
type ImageElementData = {
  ui: UIFile //+
  class: 'image'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  image: string
  display: ImageElementDisplay
  flip: FlipMode
  blend: BlendingMode | 'mask'
  shiftX: number
  shiftY: number
  clip: ImageClip
  border: number
  tint: ImageTint
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 图像元素显示模式 */
type ImageElementDisplay = 'stretch' | 'tile' | 'clip' | 'slice'

/** 翻转模式 */
type FlipMode = 'none' | 'horizontal' | 'vertical' | 'both'

/** 文本元素数据 */
type TextElementData = {
  ui: UIFile //+
  class: 'text'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  direction: TextElementDirection
  horizontalAlign: HorizontalAlignment
  verticalAlign: VerticalAlignment
  content: string
  size: number
  lineSpacing: number
  letterSpacing: number
  color: string
  font: string
  typeface: TypeFace
  effect: TextEffect
  overflow: TextOverflowMode
  blend: BlendingMode
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 水平对齐 */
type HorizontalAlignment = 'left' | 'center' | 'right'

/** 垂直对齐 */
type VerticalAlignment = 'top' | 'middle' | 'bottom'

/** 文本元素文字方向 */
type TextElementDirection = 'horizontal-tb' | 'vertical-lr' | 'vertical-rl'

/** 字型 */
type TypeFace = 'regular' | 'bold' | 'italic' | 'bold-italic'

/** 文字效果 */
type TextEffect = TextEffectNone | TextEffectShadow | TextEffectStroke | TextEffectOutline

/** 文字效果 - 无 */
type TextEffectNone = {
  type: 'none'
}

/** 文字效果 - 阴影 */
type TextEffectShadow = {
  type: 'shadow'
  shadowOffsetX: number
  shadowOffsetY: number
  color: string
}

/** 文字效果 - 描边 */
type TextEffectStroke = {
  type: 'stroke'
  strokeWidth: number
  color: string
}

/** 文字效果 - 轮廓 */
type TextEffectOutline = {
  type: 'outline'
  color: string
}

/** 文本溢出模式 */
type TextOverflowMode = 'visible' | 'wrap' | 'truncate' | 'wrap-truncate'

/** 文本框元素数据 */
type TextBoxElementData = {
  ui: UIFile //+
  class: 'textbox'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  type: TextBoxContentType
  align: HorizontalAlignment
  text: string
  maxLength: number
  number: number
  min: number
  max: number
  decimals: number
  padding: number
  size: number
  font: string
  color: string
  selectionColor: string
  selectionBgColor: string
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 文本框内容类型 */
type TextBoxContentType = 'text' | 'number'

/** 文本框影子输入框 */
interface TextBoxShadowInput extends HTMLInputElement {
  target?: TextBoxElement
  events?: Array<[string, (event: any) => void]>
}

/** 对话框元素数据 */
type DialogBoxElementData = {
  ui: UIFile //+
  class: 'dialogbox'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  content: string
  interval: number
  size: number
  lineSpacing: number
  letterSpacing: number
  color: string
  font: string
  typeface: TypeFace
  effect: TextEffect
  blend: BlendingMode
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 进度条元素数据 */
type ProgressBarElementData = {
  ui: UIFile //+
  class: 'progressbar'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  image: string
  display: ProgressBarElementDisplay
  clip: ImageClip
  type: ProgressBarElementType
  centerX: number
  centerY: number
  startAngle: number
  centralAngle: number
  step: number
  progress: number
  blend: BlendingMode
  colorMode: ProgressBarElementColorMode
  color: ColorArray
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 进度条元素显示模式 */
type ProgressBarElementDisplay = 'stretch' | 'clip'

/** 进度条元素类型 */
type ProgressBarElementType = 'horizontal' | 'vertical' | 'round'

/** 进度条元素颜色模式 */
type ProgressBarElementColorMode = 'texture' | 'fixed'

/** 按钮元素数据 */
type ButtonElementData = {
  ui: UIFile //+
  class: 'button'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  display: ImageElementDisplay
  normalImage: string
  normalClip: ImageClip
  hoverImage: string
  hoverClip: ImageClip
  activeImage: string
  activeClip: ImageClip
  flip: FlipMode
  border: number
  imagePadding: number
  imageOpacity: number
  imageEffect: ButtonElementImageEffect
  normalTint: ImageTint
  hoverTint: ImageTint
  activeTint: ImageTint
  direction: TextDirection
  horizontalAlign: HorizontalAlignment
  verticalAlign: VerticalAlignment
  content: string
  size: number
  letterSpacing: number
  textPadding: number
  font: string
  typeface: TypeFace
  textEffect: TextEffect
  normalColor: string
  hoverColor: string
  activeColor: string
  hoverSound: string
  clickSound: string
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 按钮元素图像效果 */
type ButtonElementImageEffect = 'none' | 'tint-1' | 'tint-2' | 'tint-3'

/** 按钮元素文字方向 */
type TextDirection = 'horizontal-tb' | 'vertical-lr'

/** 动画元素数据 */
type AnimationElementData = {
  ui: UIFile //+
  class: 'animation'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  animation: string
  motion: string
  autoplay: boolean
  rotatable: boolean
  angle: number
  frame: number
  offsetX: number
  offsetY: number
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 视频元素数据 */
type VideoElementData = {
  ui: UIFile //+
  class: 'video'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  video: string
  playbackRate: number
  loop: boolean
  flip: FlipMode
  blend: BlendingMode
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 窗口元素数据 */
type WindowElementData = {
  ui: UIFile //+
  class: 'window'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  layout: WindowElementLayout
  scrollX: number
  scrollY: number
  gridWidth: number
  gridHeight: number
  gridGapX: number
  gridGapY: number
  paddingX: number
  paddingY: number
  overflow: WindowElementOverflow
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 窗口元素布局 */
type WindowElementLayout = 'normal' | 'horizontal-grid' | 'vertical-grid'

/** 窗口元素溢出模式 */
type WindowElementOverflow = 'visible' | 'hidden'

/** 容器元素数据 */
type ContainerElementData = {
  ui: UIFile //+
  class: 'container'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  referenceId?: string //+
  pointerEvents: PointerEvents
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

/** 引用元素数据 */
type ReferenceElementData = {
  ui: UIFile //+
  class: 'reference'
  name: string
  enabled: boolean
  expanded: boolean
  hidden: boolean
  locked: boolean
  presetId: string
  prefabId: string
  synchronous: boolean
  transform: TransformData
  events: HashMap<CommandFunctionList> //*
  scripts: Array<ScriptData>
  children: Array<UIElementData>
}

type ImageElementConstructor = new (...args: any[]) => any
type TextElementConstructor = new (...args: any[]) => any
type TextBoxElementConstructor = new (...args: any[]) => any
type DialogBoxElementConstructor = new (...args: any[]) => any
type ProgressBarElementConstructor = new (...args: any[]) => any
type ButtonElementConstructor = new (...args: any[]) => any
type AnimationElementConstructor = new (...args: any[]) => any
type VideoElementConstructor = new (...args: any[]) => any
type WindowElementConstructor = new (...args: any[]) => any
type ContainerElementConstructor = new (...args: any[]) => any

/** 元素类映射表 */
type ElementClassMap = {
  image: ImageElementConstructor
  text: TextElementConstructor
  textbox: TextBoxElementConstructor
  dialogbox: DialogBoxElementConstructor
  progressbar: ProgressBarElementConstructor
  button: ButtonElementConstructor
  animation: AnimationElementConstructor
  video: VideoElementConstructor
  window: WindowElementConstructor
  container: ContainerElementConstructor
}

/** 按钮相对方向 */
type ButtonRelativeDirection = 'Up' | 'Down' | 'Left' | 'Right'

/** 元素基类接口 */
interface UIElement {
  focusMode?: FocusMode
  focusCancelable?: boolean
  draw(): void
  resize(): void
  updateTextContent?(): void
  updatePrinter?(): void
}

/** 焦点模式 */
type FocusMode = 'control-child-buttons' | 'control-descendant-buttons'

/** 极简界面元素数据 */
interface MiniUIElementData {
  presetId: string
  referenceId?: string
  name: string
  pointerEvents: PointerEvents
  events: HashMap<CommandFunctionList>
  scripts: Array<ScriptData>
  transform: TransformData
}

/** 极简图像元素数据 */
interface MiniImageElementData extends MiniUIElementData {
  image: string
  display: ImageElementDisplay
  flip: FlipMode
  blend: BlendingMode
  shiftX: number
  shiftY: number
  clip: ImageClip
  border: number
  tint: ImageTint
}

/** 极简文本元素数据 */
interface MiniTextElementData extends MiniUIElementData {
  direction: TextElementDirection
  horizontalAlign: HorizontalAlignment
  verticalAlign: VerticalAlignment
  content: string
  size: number
  lineSpacing: number
  letterSpacing: number
  color: string
  font: string
  typeface: TypeFace
  effect: TextEffect
  overflow: TextOverflowMode
  blend: BlendingMode
}

/** 动态文本更新器 */
type DynamicTextUpdater = {
  /**
   * 变化时回调函数
   * @param content 新的内容
   */
  onChange: (content: string) => void
  /** 更新函数 */
  update: () => void
}

/** 极简文本框元素数据 */
interface MiniTextBoxElementData extends MiniUIElementData {
  type: TextBoxContentType
  align: HorizontalAlignment
  text: string
  maxLength: number
  number: number
  min: number
  max: number
  decimals: number
  padding: number
  size: number
  font: string
  color: string
  selectionColor: string
  selectionBgColor: string
}

/** 极简对话框元素数据 */
interface MiniDialogBoxElementData extends MiniUIElementData {
  content: string
  interval: number
  size: number
  lineSpacing: number
  letterSpacing: number
  color: string
  font: string
  typeface: TypeFace
  effect: TextEffect
  blend: BlendingMode
}

/** 极简进度条元素数据 */
interface MiniProgressBarElementData extends MiniUIElementData {
  image: string
  display: ProgressBarElementDisplay
  clip: ImageClip
  type: ProgressBarElementType
  centerX: number
  centerY: number
  startAngle: number
  centralAngle: number
  step: number
  progress: number
  blend: BlendingMode
  colorMode: ProgressBarElementColorMode
  color: ColorArray
}

/** 进度条响应数据 */
type ProgressBarResponse = {
  vertices: Float32Array
  angles: Float64Array
  array: Float64Array
  vertexLength: number
  drawingLength: number
}

/** 按钮元素状态 */
type ButtonElementState = 'normal' | 'hover' | 'active'

/** 极简视频元素数据 */
interface MiniVideoElementData extends MiniUIElementData {
  video: string
  playbackRate: number
  loop: boolean
  flip: FlipMode
  blend: BlendingMode
}

/** HTML视频播放器 */
interface HTMLVideoPlayer extends HTMLVideoElement {
  guid: string
}

/** 极简窗口元素数据 */
interface MiniWindowElementData extends MiniUIElementData {
  layout: WindowElementLayout
  scrollX: number
  scrollY: number
  gridWidth: number
  gridHeight: number
  gridGapX: number
  gridGapY: number
  paddingX: number
  paddingY: number
  overflow: WindowElementOverflow
}
/** 变量文件数据 */
type VariablesFile = Array<VariableFolder | VariableItem>

/** 变量文件夹 */
type VariableFolder = {
  class: 'folder'
  name: string
  expanded: boolean
  children: Array<VariableFolder | VariableItem>
}

/** 变量对象 */
type VariableItem = {
  id: string
  name: string
  value: boolean | number | string | null
  sort: number
  note: string
}

/** 变量群组列表 */
type VariableGroupList = [Array<VariableItem>, Array<VariableItem>, Array<VariableItem>]

/** 变量写入器 */
type VariableSetter = {
  get(): AttributeValue
  set(value: AttributeValue): void
}

/** 属性文件数据 */
type AttributeFile = {
  settings: {
    actor: string
    skill: string
    state: string
    item: string
    equipment: string
    element: string
  }
  keys: AttributeDirectory
}

/** 属性目录列表 */
type AttributeDirectory = Array<AttributeFolder | Attribute>

/** 属性文件夹 */
type AttributeFolder = {
  class: string
  id: string
  name: string
  expanded: boolean
  children: AttributeDirectory
}

/** 属性对象 */
type Attribute = {
  id: string
  key: string
  type: string
  name: string
  enum: string
  note: string
}

/** 属性群组 */
type AttributeGroup = ItemGroup<Attribute>

/** 枚举文件数据 */
type EnumerationFile = {
  settings: {
    'shortcut-key': string
    'cooldown-key': string
    'equipment-slot': string
    'global-event': string
    'scene-event': string
    'actor-event': string
    'skill-event': string
    'state-event': string
    'equipment-event': string
    'item-event': string
    'region-event': string
    'light-event': string
    'animation-event': string
    'particle-event': string
    'parallax-event': string
    'tilemap-event': string
    'element-event': string
  }
  strings: EnumerationDirectory
}

/** 枚举目录列表 */
type EnumerationDirectory = Array<EnumerationFolder | Enumeration>

/** 枚举文件夹 */
type EnumerationFolder = {
  class: 'folder'
  id: string
  name: string
  expanded: boolean
  children: EnumerationDirectory
}

/** 枚举对象 */
type Enumeration = {
  id: string
  value: string
  name: string
  note: string
}

/** 枚举群组 */
type EnumerationGroup = ItemGroup<Enumeration>
/** WebGL2渲染上下文接口 */
interface WebGL2RenderingContext {
  /** 是否垂直翻转渲染(Y轴系数) */
  flip: 1 | -1
  /** 不透明度 */
  alpha: number
  /** 混合模式 */
  blend: BlendingMode
  /** 平面矩阵 */
  matrix: Matrix
  /** 画布宽度 */
  width: number
  /** 画布高度 */
  height: number
  /** 当前程序 */
  program: ActiveWebGLProgram
  /** 当前绑定FBO */
  binding: WebGLFramebuffer | null
  /** 是否处于遮罩模式 */
  masking: boolean
  /** 是否开启深度检测 */
  depthTest: boolean
  /**
   * 最大纹理尺寸
   * - PC: 16384, Mobile: 4096，超过会出错
   * - 如果需要兼容移动设备，使用4096x4096分辨率以内的图像文件
   */
  maxTexSize: number
  /** 环境光对象 */
  ambient: {
    red: number
    green: number
    blue: number
  }
  /** 纹理管理器 */
  textureManager: TextureManager
  /** 最大绑定纹理数量(通常是16) */
  maxTexUnits: number
  /** 反射光纹理 */
  reflectedLightMap: ReflectedLightTexture
  /** 直射光纹理 */
  directLightMap: DirectLightTexture
  /** 模板纹理 */
  stencilTexture: Texture
  /** 遮罩纹理 */
  maskTexture: MaskTexture
  /** 临时纹理 */
  tempTexture: Texture
  /** 图层数组 */
  layers: Uint32Array
  /** 零值数组 */
  zeros: Uint32Array
  /** 类型数组集合 */
  arrays: {
    0: {
      uint8: Uint8Array
      uint16: Uint16Array
      uint32: Uint32Array
      float32: Float32Array
      float64: Float64Array
    }
    1: {
      uint8: Uint8Array
      uint16: Uint16Array
      uint32: Uint32Array
      float32: Float32Array
      float64: Float64Array
    }
    2: {
      uint32: Uint32Array
      float32: Float32Array
    }
    3: {
      uint32: Uint32Array
      float32: Float32Array
    }
  }
  /** 通用帧缓冲区 */
  frameBuffer: WebGLFramebuffer
  /** 通用顶点缓冲区 */
  vertexBuffer: WebGLBuffer
  /** 通用元素索引缓冲区 */
  elementBuffer: WebGLBuffer
  /** 批量渲染器 */
  batchRenderer: BatchRenderer
  /** 离屏纹理(启用深度缓冲区) */
  offscreen: {
    enabled: boolean
    current: OffscreenTexture
    last: OffscreenTexture
  }
  /** 图像程序 */
  imageProgram: WebGLImageProgram
  /** 图块程序 */
  tileProgram: WebGLTileProgram
  /** 精灵程序 */
  spriteProgram: WebGLSpriteProgram
  /** 粒子程序 */
  particleProgram: WebGLParticleProgram
  /** 光源程序 */
  lightProgram: WebGLLightProgram
  /** 图形程序 */
  graphicProgram: WebGLGraphicProgram
  /** WebGL画布容器元素 */
  container: WebGLContainerElement
  /** 初始化 */
  initialize(): void
  /** 更新混合模式方法 */
  updateBlending(): void
  /**
   * 创建程序对象
   * @param vshader 顶点着色器代码
   * @param fshader 片元着色器代码
   * @returns WebGL程序
   */
  createProgramWithShaders(vshader: string, fshader: string): WebGLProgram
  /**
   * 加载着色器
   * @param type 着色器类型
   * @param source 着色器代码
   * @returns WebGL着色器
   */
  loadShader(type: number, source: string): WebGLShader
  /**
   * 创建图像程序
   * @returns WebGL程序
   */
  createImageProgram(): WebGLImageProgram
  /**
   * 创建图块程序
   * @returns WebGL程序
   */
  createTileProgram(): WebGLTileProgram
  /**
   * 创建精灵程序
   * @returns WebGL程序
   */
  createSpriteProgram(): WebGLSpriteProgram
  /**
   * 创建粒子程序
   * @returns WebGL程序
   */
  createParticleProgram(): WebGLParticleProgram
  /**
   * 创建光源程序
   * @returns WebGL程序
   */
  createLightProgram(): WebGLLightProgram
  /**
   * 创建图形程序
   * @returns WebGL程序
   */
  createGraphicProgram(): WebGLGraphicProgram
  /**
   * 重置状态
   */
  reset(): void
  /**
   * 更新遮罩模式
   */
  updateMasking(): void
  /**
   * 创建混合模式更新器
   * @returns 更新混合模式函数
   */
  createBlendingUpdater(): () => void
  /**
   * 设置环境光
   */
  setAmbientLight(light: GLAmbientLight): void
  /**
   * 调整光影纹理
   */
  resizeLightMap(): void
  /**
   * 更新光照纹理大小
   */
  updateLightTexSize(): void
  /**
   * 更新纹理采样器数量
   * @param samplerNum 采样器数量
   */
  updateSamplerNum(samplerNum: number): void
  /**
   * 绑定帧缓冲对象
   * @param fbo 帧缓冲对象
   */
  bindFBO(fbo: WebGLFramebuffer): void
  /**
   * 解除帧缓冲对象的绑定
   */
  unbindFBO(): void
  /**
   * 设置视口大小(单位:像素)
   * @param x 视口X
   * @param y 视口Y
   * @param width 视口宽度
   * @param height 视口高度
   */
  setViewport(x: number, y: number, width: number, height: number): void
  /**
   * 重置视口大小
   */
  resetViewport(): void
  /**
   * 激活离屏渲染
   */
  enableOffscreen(enabled: boolean): void
  /**
   * 切换离屏纹理
   */
  switchOffscreen(): void
  /**
 * 调整画布大小
 * @param width 画布宽度
 * @param height 画布高度
 */
  resize(width: number, height: number): void
  /**
   * 绘制图像
   * @param texture 图像纹理
   * @param dx 绘制位置X
   * @param dy 绘制位置Y
   * @param dw 绘制宽度
   * @param dh 绘制高度
   * @param tint 图像色调
   */
  drawImage(texture: Texture, dx: number, dy: number, dw: number, dh: number, tint?: ImageTint): void
  /**
   * 绘制指定颜色的图像
   * @param texture 图像纹理
   * @param dx 绘制位置X
   * @param dy 绘制位置Y
   * @param dw 绘制宽度
   * @param dh 绘制高度
   * @param color 整数颜色
   */
  drawImageWithColor(texture: Texture, dx: number, dy: number, dw: number, dh: number, color: number): void
  /**
   * 绘制切片图像
   * @param texture 图像纹理
   * @param dx 绘制位置X
   * @param dy 绘制位置Y
   * @param dw 绘制宽度
   * @param dh 绘制高度
   * @param clip 图像裁剪区域
   * @param border 切片边框宽度
   * @param tint 图像色调
   */
  drawSliceImage(texture: ImageTexture, dx: number, dy:number, dw: number, dh: number, clip: ImageClip, border: number, tint: ImageTint): void
  /**
   * 填充矩形
   * @param dx 绘制位置X
   * @param dy 绘制位置Y
   * @param dw 绘制宽度
   * @param dh 绘制高度
   * @param color 整数颜色
   */
  fillRect(dx: number, dy: number, dw: number, dh: number, color: number): void
  /**
   * 创建普通纹理
   * @param options 普通纹理选项
   * @returns WebGL纹理
   */
  createNormalTexture(options?: NormalTextureOptions): BaseTexture
  /**
   * 创建图像纹理
   * @param image 图像文件ID或HTML图像元素
   * @param options 图像纹理选项
   * @returns WebGL纹理
   */
  createImageTexture(image: string | HTMLImageElement, options?: ImageTextureOptions): BaseTexture
  /**
   * 创建纹理帧缓冲对象
   * @param texture 纹理
   * @returns WebGL帧缓冲对象
   */
  createTextureFBO(texture: FBOTexture): WebGLFramebuffer
}

/** WebGL1渲染上下文接口(兼容) */
interface WebGLRenderingContext {
  MIN: 0x8007
  MAX: 0x8008
  createVertexArray(): WebGLVertexArrayObjectOES | null
  deleteVertexArray(arrayObject: WebGLVertexArrayObjectOES | null): void
  isVertexArray(arrayObject: WebGLVertexArrayObjectOES | null): GLboolean
  bindVertexArray(arrayObject: WebGLVertexArrayObjectOES | null): void
  bufferData(target: GLenum, srcData: Uint8Array, usage: GLenum, srcOffset: GLuint, length: GLuint): void
  texSubImage2D(target: GLenum, level: GLint, xoffset: GLint, yoffset: GLint, width: GLsizei, height: GLsizei, format: GLenum, type: GLenum, pixels: ArrayBufferView | HTMLImageElement | null): void;
}

/** 画布2D渲染上下文接口 */
interface CanvasRenderingContext2D {
  /** 擦除画布 */
  clear(): void
  /**
   * 调整画布大小
   * @param width 画布宽度
   * @param height 画布高度
   */
  resize(width: number, height: number): void
}

/** HTML图像元素接口 */
interface HTMLImageElement {
  guid: string
}

/** GL环境光 */
type GLAmbientLight = {
  /** 红[0, 255] */
  red: number
  /** 绿[0, 255] */
  green: number
  /** 蓝[0, 255] */
  blue: number
}

interface WebGLTexture {
  on(type: string, callback: Function): void
  reply(type: string): void
}

/** 普通纹理选项 */
type NormalTextureOptions = {
  /** GL纹理放大过滤器 */
  magFilter?: number
  /** GL纹理缩小过滤器 */
  minFilter?: number
  /** 纹理坐标水平填充 */
  wrapS?: number
  /** 纹理坐标垂直填充 */
  wrapT?: number
  /** GL颜色格式 */
  format?: number
}

/** 图像纹理选项 */
type ImageTextureOptions = {
  /** GL纹理放大过滤器 */
  magFilter?: number
  /** GL纹理缩小过滤器 */
  minFilter?: number
}

/** FBO纹理 */
interface FBOTexture extends Texture {
  depthStencilBuffer: WebGLRenderbuffer
  resize(width: number, height: number): FBOTexture
}

/** 反射光纹理 */
interface ReflectedLightTexture extends FBOTexture {
  fbo: WebGLFramebuffer
  scale: number
  paddingLeft: number
  paddingTop: number
  paddingRight: number
  paddingBottom: number
  expansionLeft: number
  expansionTop: number
  expansionRight: number
  expansionBottom: number
  maxExpansionLeft: number
  maxExpansionTop: number
  maxExpansionRight: number
  maxExpansionBottom: number
  clipX: number
  clipY: number
  clipWidth: number
  clipHeight: number
  innerWidth: number
  innerHeight: number
}

/** 直射光纹理 */
interface DirectLightTexture extends FBOTexture {
  fbo: WebGLFramebuffer
}

/** 遮罩纹理 */
interface MaskTexture extends FBOTexture {
  fbo: WebGLFramebuffer
  binding: ImageElement | null
}

/** 离屏渲染纹理 */
interface OffscreenTexture extends FBOTexture {
  fbo: WebGLFramebuffer
}

/** WebGL画布容器 */
type LoadingProgressElement = HTMLDivElement

interface WebGLContainerElement extends HTMLDivElement {
  info?: StatisticsElement
  progress?: LoadingProgressElement
  log?: MessageElement
}

/** 统计信息元素 */
interface StatisticsElement extends HTMLDivElement {
  renderer: RendererModule
}

/** 消息元素 */
interface MessageElement extends HTMLDivElement {
  timestamp: number
  updater: UpdaterModule
}

/** 已激活的WebGL程序 */
type ActiveWebGLProgram =
| WebGLImageProgram
| WebGLTileProgram
| WebGLSpriteProgram
| WebGLParticleProgram
| WebGLLightProgram
| WebGLGraphicProgram

/** WebGL图像程序 */
interface WebGLImageProgram extends WebGLProgram {
  use(): WebGLImageProgram
  vao: WebGLVertexArrayObjectImage
  flip: 0 | 1 | -1
  alpha: number
  masking: boolean
  a_Position: number
  a_TexCoord: number
  a_Opacity: number
  u_Matrix: WebGLUniformLocation
  u_Ambient: WebGLUniformLocation
  u_LightMode: WebGLUniformLocation
  u_LightCoord: WebGLUniformLocation
  u_LightTexSize: WebGLUniformLocation
  u_Viewport: WebGLUniformLocation
  u_Masking: WebGLUniformLocation
  u_MaskSampler: WebGLUniformLocation
  u_ColorMode: WebGLUniformLocation
  u_Color: WebGLUniformLocation
  u_Tint: WebGLUniformLocation
  u_Repeat: WebGLUniformLocation
}

/** WebGL顶点数组对象 - 图像 */
interface WebGLVertexArrayObjectImage extends WebGLVertexArrayObject {
  a110: WebGLVertexArrayObject
}

/** WebGL图块程序 */
interface WebGLTileProgram extends WebGLProgram {
  use(): WebGLTileProgram
  vao: WebGLVertexArrayObject
  flip: 0 | 1 | -1
  alpha: number
  samplerNum: number
  a_Position: number
  a_TexCoord: number
  a_TexIndex: number
  u_Matrix: WebGLUniformLocation
  u_Ambient: WebGLUniformLocation
  u_LightMode: WebGLUniformLocation
  u_LightTexSize: WebGLUniformLocation
  u_Samplers: Array<WebGLUniformLocation>
}

/** WebGL精灵程序 */
interface WebGLSpriteProgram extends WebGLProgram {
  use(): WebGLSpriteProgram
  vao: WebGLVertexArrayObject
  flip: 0 | 1 | -1
  alpha: number
  samplerNum: number
  a_Position: number
  a_TexCoord: number
  a_TexParam: number
  a_Tint: number
  a_LightCoord: number
  u_Matrix: WebGLUniformLocation
  u_LightTexSize: WebGLUniformLocation
  u_Samplers: Array<WebGLUniformLocation>
}

/** WebGL粒子程序 */
interface WebGLParticleProgram extends WebGLProgram {
  use(): WebGLParticleProgram
  vao: WebGLVertexArrayObject
  flip: number
  alpha: number
  a_Position: number
  a_TexCoord: number
  a_Color: number
  u_Matrix: WebGLUniformLocation
  u_Ambient: WebGLUniformLocation
  u_LightMode: WebGLUniformLocation
  u_LightTexSize: WebGLUniformLocation
  u_Mode: WebGLUniformLocation
  u_Tint: WebGLUniformLocation
}

/** WebGL光源程序 */
interface WebGLLightProgram extends WebGLProgram {
  use(): WebGLLightProgram
  vao: WebGLVertexArrayObjectLight
  a_Position: number
  a_LightCoord: number
  a_LightColor: number
  u_Matrix: WebGLUniformLocation
  u_LightMode: WebGLUniformLocation
}

/** WebGL顶点数组对象 - 光源 */
interface WebGLVertexArrayObjectLight extends WebGLVertexArrayObject {
  a110: WebGLVertexArrayObject
}

/** WebGL图形程序 */
interface WebGLGraphicProgram extends WebGLProgram {
  use(): WebGLGraphicProgram
  vao: WebGLVertexArrayObjectGraphic
  alpha: number
  a_Position: number
  a_Color: number
  u_Matrix: WebGLUniformLocation
}

/** WebGL顶点数组对象 - 图形 */
interface WebGLVertexArrayObjectGraphic extends WebGLVertexArrayObject {
  a10: WebGLVertexArrayObject
}
