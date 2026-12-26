# Changelog

本项目的主要变更记录在此。发布条目的版本号必须与 `packages/editor/package.json` 一致。

## [Unreleased]

### Fixed

- 修复 CI：补齐 ui-kit `paramList` 控件类型夹具与 `param-list` 类型注册测试、修正开发插件测试跨平台 `/@fs` 路径断言、E2E 扩展宿主/命令面板用例改用已安装示例插件，并修复沙箱组件在布局停靠移动时挂载目标尚未连接的竞态

### Changed

- 插件支持在项目根目录使用 `ymext.config.ts`（优先）及 `.mts`/`.cts`/`.js`/`.mjs`/`.cjs`/`.json` 定义 manifest（直接默认导出对象并用 `satisfies PluginManifest` 获得完整 `PluginManifest` 与扩展点贡献类型提示，也支持 `definePluginConfig` / `{ manifest }` / `{ plugin }`），配置文件优先于 `package.json` 的 `yami.plugin`；`ymext build`/`dev`/`verify`/`pack`、编辑器开发插件发现与模板插件组装统一读取配置并支持配置变更热更新；`ymext create` 各模板及仓库 `plugins/` 下全部插件统一改为类型化的 `ymext.config.ts`，插件源码直接导入配置 manifest
- 移除内置示例插件 `yami.builtin.welcome` 及其欢迎页、示例设置/检查器字段、状态栏与主题贡献；原来的「网络」指令组迁移到独立插件 `plugins/network`（`runtime.commandGroups` + 7 个运行时脚本指令），核心引擎与编辑器移除网络指令实现、命令窗口、表单 composable 与默认命令组，并支持插件指令组在指令建议列表中显示为分组、`repeatable-group` 参数字段；修复插件指令组文件夹与组内指令被命令建议列表本地化逻辑覆盖成 `command.group:*` / `command.<guid>` 键名的问题
- 编辑器扩展系统融合重构：manifest v2 引入 `kind`（editor / runtime / command / script）与 `template` 联动，模板插件可贡献 `runtime.plugins` / `runtime.commands` / `runtime.commandGroups` / `runtime.scripts`；新增运行时指令组贡献点，支持组内嵌套指令或 `groupId` 归组，并在编辑器运行时页、命令面板、模板组装与部署导出中统一管理
- 移除旧版插件窗口（F9）、自定义指令窗口（F10）、JSDoc 插件元数据解析与旧版 `manifestVersion: 1` 插件兼容
- `template-arpg` 的插件迁移到仓库根 `plugins/` 独立仓库维护，统一为 minimal 模板写法（`src/index.ts` `definePlugin` + `ctx.register` 注册运行时贡献、`devEntry`/`entries.editor` 构建入口），脚本移除 JSDoc 元数据，参数/指令/脚本元数据声明在扩展 manifest
- 模板构建生成 `Data/runtime-plugins.json`，模板运行时与编辑器扩展共用运行时元数据；编辑器运行时页的启停与参数修改写回 `Data/plugins.json` / `Data/commands.json`
- 扩展窗口各贡献页签按当前选中插件筛选；插件 CLI 支持带编辑器入口的模板插件构建、校验与安装
- 模板插件仓库移除 `zh-CN` / `en-US` 语言子目录，负载收敛为单一规范路径并以 `src/`（编辑器扩展 + i18n）、`runtime/`（运行时脚本）、`assets/`（模板资源）重新组织；构建按 manifest `script` 路径生成 `dist/template/Assets/Extensions/<plugin>/...`；插件元数据 i18n 改用扩展内置 i18n（`src/i18n.ts` + `ctx.i18n.addMessages` / `ctx.i18n.t`），消息键由 manifest 贡献声明 `i18nKey` 或参数级 `titleKey` / `descriptionKey` / `labelKey` 决定，不再生成带 GUID 的键名
- 模板运行时脚本改写为扩展写法：`export default definePlugin({ name, activate(ctx) { ctx.register('script', { ... }) } })`，运行时新增全局 `definePlugin` 与脚本适配器、在参数注入后激活脚本并拒绝旧 `class implements Script<T>` 写法
- `plugins/*` 纳入根 pnpm workspace（monorepo），插件使用 `workspace:*` / `catalog:` 依赖与统一 `ymext` / `tsc` 脚本，新增 `plugins:typecheck` / `plugins:build` / `plugins:verify` 根脚本
- `ymext create` 支持创建 runtime / command / script 类型模板插件
- `template-arpg` 改为标准 Vite 工程：原 `runtime/Script` 源码迁入 `src/`，静态文件迁入 `public/`，根 `index.html` 作为模板页面；Vite 将运行时引擎与依赖打包为单一 ESM 文件 `dist/Dist/Script/runtime.js`（页面以 `<script type="module">` 加载），模板组装脚本合并 `dist`、语言包与插件负载；编辑器部署只复制打包后的运行时文件
- 模板产物移除 `Script` 下的引擎 `.ts` 源码与 `yami` / `electron` / `node.js` 类型目录，改为 Vite 构建生成单个 `Script/runtime.d.ts` 与 `Script/yami.ts`；移除模板包内 vendored 的 `node.js` / `electron` 类型，节点类型改由 `@types/node` 提供，插件与引擎运行时统一通过 `window.require` / `window.process` / `window.__dirname` 访问宿主能力
- 原 `yami.xxx.d.ts` 声明全部删除并合并进引擎 `src/types.ts`，构建生成自包含的 `dist/index.d.ts` 与 `dist/Script/runtime.d.ts`；`@open-yami/template-arpg` 及 `@open-yami/template-arpg/runtime` 导出全部原有类型，其他包无需再引入或复制 yami 类型声明
- 模板运行时依赖 `axios`、`exceljs` 改由 pnpm 安装并随 Vite 打包进单一 ESM 运行时文件，移除 `public/Module`、部署时的手动脚本复制及 `index.html` 中的手动脚本标签；引擎与插件共享运行时注入的全局对象
- 模板运行时引擎全局对象改为实时 getter/setter 映射，修复 WebGL 初始化后才赋值的 `GL`、事件执行中更新的 `CurrentEvent` 等可变绑定在插件脚本中读到旧值的问题；`dev:assemble:*` 脚本补充执行工程 `tsc` 编译，保证组装产物可直接运行
- `@open-yami/export-electron` 的 `dev` 入口改为与 `@open-yami/template-arpg` 联动：自动监听并组装/编译模板、加载 `out/<resource>`，模板产物变化后自动热更刷新播放器窗口；现有 `pnpm debug:template` 统一委托该入口，保留 `--lang`/`--inspect`/`--player-only`/`--watch` 兼容参数
- 各插件的 `tsconfig.json` 纳入 `runtime/**/*.ts` 并引用模板构建生成的 `dist/Script/runtime.d.ts`，修复编辑器打开插件运行时脚本时缺少 `HashMap`、`Actor`、`definePlugin` 等全局类型的问题
- 插件 `runtime/` 下运行时脚本源文件与 manifest `script` 路径移除 GUID 后缀，改由 `ymext build/pack` 与模板组装按贡献 `id` 注入目标文件名；`ymext create` 为运行时脚本贡献单独生成 16 位脚本 GUID
- 扩展窗口「运行时」页的插件参数输入改为使用 Yami 表单组件（TextBox / NumberBox / SelectBox / CheckBox / ColorBox / TextArea），插件与指令开关及运行按钮也统一使用 Yami 组件；修复复杂/自定义参数字段的多行输入框高度塌陷，以及欢迎页打开已移除的 `plugin` 窗口的警告；修复欢迎页按钮被全局按钮样式设为绝对定位导致的错位；扩展窗口「设置」页的 string / number / boolean / select 设置项以及 `BuiltinAccentField` 自定义字段、欢迎页与插件视图占位按钮均改用 Yami 组件

### Fixed

- 编辑器开发模式 `local-file` 代理兼容带小数的时间戳版本参数，修复 Windows 复制模板工程后图片路径 `?ver=<mtimeMs>` 无法去除、加载 404 的问题
- 插件运行时指令新增 `param-list` 参数类型：编辑器通用参数面板改用 Yami `ParamList` 渲染并恢复键值编辑窗口，网络插件 RequestURL / DownloadFile / UploadFile / HttpRequest 的 headers 与 data 参数改用 ParamList；修复 WebSocketSend 的 data 被误标为列表的问题

## [1.0.21] - 2026-12-21

### Changed

- 完成编辑器剩余组件契约迁移：参数面板、变量控件、树形列表、设置窗口与检查器改用 Vue 组件实例和节点表
- 参数面板、树形列表与本地化属性改用声明式 Vue 渲染
- 窗口栈与模态状态统一由窗口 store 管理
- UI 组件库内部导入改用 `@ui-kit/*` 路径别名

### Fixed

- 修复数字输入框 `std` / `dev` 前缀与输入值重叠
- 修复自定义脚本命令首次打开时参数面板为空导致的 `update` 报错
- 修复动画精灵图列表新建及粘贴时生成 id 报错
- 修复事件命令名称与属性枚举下拉为空、选择列表滚动位置不正确的问题
- 修复脚本命令列表折叠标记、参数列表元素片段与粒子列表复制操作
- 修复文本捕获插入富文本控件时的 `insert` 报错
- 修复窗口确认/取消文案本地化，以及检查器页面管理器与样式作用域问题

## [1.0.20] - 2026-12-16

### Added

- 事件编辑器 AI 助手：会话、上下文索引、命令生成与应用、回合回滚、文件访问和对象树上下文
- 项目级 AI 助手面板与项目操作（属性、场景对象、文件）
- 设置窗口双栏布局
- Windows 新增 zip 构建产物
- 资源安装支持 `minEditorVersion` 兼容性校验

### Changed

- 样式系统迁移到 Dart Sass / SCSS，颜色统一为语义 token
- 编辑器窗口、文件浏览器与布局继续迁移到组件实例 API 和 Vue 回调
- 升级 pnpm 12.29.0、Vue 3.6 与 Node 24 基线
- 资源与 GitHub 数据请求、JavaScript 校验/压缩等逻辑放到主进程

### Fixed

- 修复启动时 Electron CSP 安全警告与项目设置初始化读取 `Data.easings` 空引用
- 修复文件浏览器底部面板分隔条无法拖拽调整高度
- 修复项目设置下拉框选项未加载或显示无效值
- 修复数字输入框滚轮滚动父列表、命令列表禁用项文字颜色异常
- 修复开发服务器重连后模块加载失败、最大化窗口句柄查找等问题
- 修复脚本命令列表的语法高亮与变更事件派发

## [1.0.19] - 2026-12-07

### Added

- 应用内自动更新：检查更新、下载进度、重启并安装（基于 electron-updater）
- 帮助菜单新增「检查更新」，更新状态与进度在独立窗口展示
- 设置 → 启动：可选择核心组件在打开项目后加载，或打开编辑器后自动加载
- 自动加载模式复用核心组件加载进度框，并在完成后自动关闭
- 模板资源支持 SemVer 版本比较，并按版本选择远端最新正式 Release
- 支持拖拽本地资源 zip / manifest 离线安装，并写入已安装版本
- 资源 zip 内嵌 `resource.json` 版本元数据，安装完成后显示成功提示

### Changed

- 资源下载与 GitHub 数据请求移到主进程，优先使用国内加速节点，失败后回退 GitHub 原始地址
- 已安装且版本一致时隐藏下载按钮，只保留删除；有新版本时才显示「更新」
- 移除编辑器配置与资源元数据中的内置编辑器版本号及旧版升级逻辑
- 清理不再使用的脚本、重复版本文件和根目录冗余脚本

### Fixed

- 本地资源解压进度卡在 94%、完成后状态不复位的问题
- 删除资源后版本记录残留、界面无反应的问题
- 资源窗口在懒加载窗口就绪前打开时的 `Title` / `Layout` 报错
- 角色闲置/移动动作下拉为空，动画为空时不显示「无」选项的问题
- 参数面板回收 select 控件时调用元素 `clear` 报错的问题

## [1.0.19-beta.2] - 2026-12-06

### Added

- 模板资源支持 SemVer 版本比较，并按版本选择远端最新正式 Release
- 支持拖拽本地资源 zip / manifest 离线安装，并写入已安装版本
- 资源 zip 内嵌 `resource.json` 版本元数据，安装完成后显示成功提示

### Changed

- 资源下载与 GitHub 数据请求移到主进程，优先使用国内加速节点，失败后回退 GitHub 原始地址
- 已安装且版本一致时隐藏下载按钮，只保留删除；有新版本时才显示「更新」
- 移除编辑器配置与资源元数据中的内置编辑器版本号及旧版升级逻辑
- 清理不再使用的脚本、重复版本文件和根目录冗余脚本

### Fixed

- 本地资源解压进度卡在 94%、完成后状态不复位的问题
- 删除资源后版本记录残留、界面无反应的问题
- 资源窗口在懒加载窗口就绪前打开时的 `Title` / `Layout` 报错
- 角色闲置/移动动作下拉为空，动画为空时不显示「无」选项的问题
- 参数面板回收 select 控件时调用元素 `clear` 报错的问题

## [1.0.19-beta.1] - 2026-12-06

### Added

- 应用内自动更新：检查更新、下载进度、重启并安装（基于 electron-updater）
- 帮助菜单新增「检查更新」，更新状态与进度在独立窗口展示

### Changed

- 编辑器更新源改为当前仓库的 GitHub Releases
- 启动更新检查受「启动时检查更新」设置控制，不再弹出重新下载提示

### Fixed

- 开发模式/未打包环境正确显示更新不可用，而不是静默失败
- Linux 大小写敏感路径下的最近项目统计读取

