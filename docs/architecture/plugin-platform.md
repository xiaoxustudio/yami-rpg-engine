# Yami 扩展插件平台（编辑器扩展宿主）

> 状态：阶段 0–2 的首个可用纵向切片已落地（SDK、宿主内核、编辑器集成、工程模板/CLI、示例插件与测试）。
> 本文是这一层的权威说明；尚未落地的能力统一列在文末「未完成与后续阶段」，避免把规划当现状。

## 1. 目标与边界

- **插件即前端工程**：每个插件是独立前端项目（`package.json` + 入口 + 可选 Vite 配置），编辑器只依赖 SDK 契约，不依赖插件源码。
- **可插拔**：运行时启用/停用/移除，贡献、监听、视图、样式由作用域整体回收；不重启编辑器。
- **可热更新**：开发态改插件 SFC 走 Vue 组件 HMR；改入口/逻辑触发插件级热重载（释放旧作用域 → 重新激活）；不出现“改了没生效”的静默状态。
- **开放编辑器**：视图、命令、检查器字段/区块、设置、菜单、状态栏、数据种类、编辑器、画布工具、导入导出、校验、主题、运行时插件/指令/系统都走同一套注册表。
- **核心边界**：插件通过 `@yami/plugin-sdk` + 宿主注入的 `ctx.core` 访问能力；不接触 Electron、`window.__nodeRequire`、Pinia 内部 store 或 DOM 全局原型。

当前把两类“插件”明确区分：

| 概念 | 含义 | 存在形式 |
| --- | --- | --- |
| 编辑器扩展插件（Extension） | 扩展编辑器界面/命令/数据能力的前端工程 | `examples/demo-plugin`，由 `PluginHost` 管理 |
| 项目插件（Game Plugin） | 游戏项目内容里的 JSDoc 插件/自定义指令 | 项目 `Assets/**`、`Data/plugins.json`，由既有 `src/plugin/*` 与游戏运行时管理（本阶段未迁移） |

`extension/` 目录仍是 Chromium 扩展加载目录，与本平台无关。

## 2. 包与依赖

```
packages/
  plugin-sdk/    @yami/plugin-sdk        插件作者唯一依赖：manifest/扩展点类型、definePlugin、Scope、semver、校验（零运行时依赖）
                 @yami/plugin-sdk/vue    Vue 侧辅助类型（defineView / defineInspectorField / defineInspectorSection）
  plugin-host/   @yami/plugin-host      宿主内核：ExtensionRegistry、PluginHost 生命周期、依赖、热重载、设置、能力门面、存储
  plugin-cli/    @yami/plugin-cli        CLI（dev/build/verify）与 Vite 预设（共享依赖外置、manifest 生成）
  editor/        壳与集成：src/plugins/*、src/components/tools/Extensions.vue、vite/plugins/yami-dev-plugins.mts
examples/
  demo-plugin/   示例扩展（独立工程，不参与 pnpm workspace 安装）
```

依赖方向：`editor → plugin-host → plugin-sdk`；插件只允许 `@yami/plugin-sdk`、`vue`/`pinia`/`vue-i18n`（共享）、`@yami/ui-kit`（共享）与自身模块。插件代码禁止 `import '@app/*'`（构建期 verify 会拦未共享的裸模块导入）。

别名与路径：

- `packages/editor/vite.config.ts`、`tsconfig.json`、`tsconfig.strict.json`、`vitest.config.ts` 都把 `@yami/plugin-sdk`、`@yami/plugin-sdk/vue`、`@yami/plugin-host` 指到源码；
- `@yami/plugin-sdk/vue` 必须在 `@yami/plugin-sdk` 之前匹配。

## 3. 插件契约

### 3.1 Manifest（`package.json` 的 `yami.plugin`，或构建产物 `dist/manifest.json`）

```json
{
	"manifestVersion": 1,
	"id": "demo.hello",
	"displayName": "Demo: Hello Yami",
	"version": "1.0.0",
	"engines": { "editor": "^1.0.0", "core": "^1.0.0", "pluginApi": "^1.0.0" },
	"permissions": ["project:read"],
	"activationEvents": ["onView:demo.hello.panel", "onCommand:demo.hello.greet"],
	"devEntry": "./src/index.ts",
	"entries": { "editor": "./dist/editor.js" },
	"contributes": { "commands": [], "views": [], "inspector.fields": [], "settings": [] }
}
```

- `id`：`[a-z0-9][a-z0-9._-]*`，全局唯一；`version` 必须是 `x.y.z`。
- `engines`：按 semver 范围校验（宿主版本 `editorVersion`/`coreVersion`、`PLUGIN_API_VERSION`）；不兼容的插件状态为 `incompatible`，不会加载代码，管理器中可查看原因。
- `permissions`：`project:read`、`project:write`、`project:files`、`user:files`、`clipboard`、`network`、`shell`、`preview:run`。宿主为每个插件构造 `CapabilityGuard`，`ctx.core` 的方法在调用时 `require(permission)`，缺失时抛 `CapabilityError`（带 `permission`/`pluginId`）。未知权限在校验期报错。
- `activationEvents`：`*`、`onStartup`、`onProjectOpen`、`onView:<viewId>`、`onCommand:<commandId>` 以及前缀通配 `onView:*`；由 `host.fireActivationEvent(event)` 触发匹配插件的懒激活。
- `contributes`：声明式贡献，按扩展点 id 分组（见 3.3）。声明式记录在插件**未激活**时就进入注册表（供索引/菜单/设置 UI 使用）；插件激活后运行时注册同一 id 会**合并**覆盖（例如补充 `component`/`run`），停用后恢复声明式记录。
- `dependencies` / `optionalDependencies`：插件 id → semver 范围。必需依赖缺失/版本不符/被停用/成环时激活失败（`failed` + `PluginHostError.code`）；可选依赖不可用时忽略。停用被依赖插件会级联停用必需依赖方；重新激活/热重载被依赖插件会自动恢复之前处于激活状态的依赖方。
- `devEntry`（开发入口，非发布字段）：dev 加载器优先使用；其次 `src/index.ts`；最后 `entries.editor`。
- `contributes` 中 `menus`、`statusBar` 的贡献 id 可省略，由注册表按 `pluginId:point:序号` 自动生成。

校验入口：`validateManifest(raw)`、`validateEngines(manifest, versions)`、`readManifestFromPackage(pkg)`（均来自 SDK）。

### 3.2 入口

```ts
import { definePlugin } from '@yami/plugin-sdk';

export default definePlugin({
	activate(ctx) {
		ctx.commands.register({ id: 'demo.hello.greet', run: () => 'hi' });
		ctx.views.register({ id: 'demo.hello.panel', component: () => import('./HelloPanel.vue') });
		ctx.on('settings:changed', () => {});
	},
	deactivate() {}
});
```

- 入口模块的默认导出（或模块本身）是 `definePlugin` 定义；`activate`/`deactivate` 可选，均为同步或异步。
- 每次激活创建独立 `Scope`；`ctx` 上所有注册、事件监听、i18n 消息、`ctx.dispose()` 都归入该作用域。停用时依次：`abort` 触发 `ctx.signal` → 调用 `deactivate()` → 释放作用域 → 兜底移除该插件的运行时贡献 → 恢复声明式贡献 → 状态回到 `inactive`。
- 模块在首次成功后缓存；`reload(id)` 复用缓存重新激活（失败重试），`hotReload(id, module)` 替换模块。两者都会先恢复激活中的必需依赖方。

### 3.3 扩展点与几何

`ExtensionPointMap`（SDK）定义了点 → 贡献类型；`EXTENSION_POINTS` 为完整列表：

| 扩展点 | 当前编辑器侧消费情况 |
| --- | --- |
| `commands` | 插件窗口「命令」页与「窗口 → 命令面板」（`CommandPalette.vue`）可列出并执行；`executeCommand` 自动懒激活归属插件；也作为 `menus` 贡献的执行目标。快捷键绑定尚未接入。 |
| `views` | 插件窗口「视图」页列出并渲染组件（`defineAsyncComponent` 语义，见 `Extensions.vue`）；尚未接入布局引擎/停靠。 |
| `inspector.fields` | 注册与列出；已注册 `type` 与组件加载器。尚未接入检查器表单渲染器。 |
| `settings` | 插件窗口「设置」页按 schema 生成表单并持久化；`ctx.settings.get` 读取合并默认值后的值；变更广播 `settings:changed`。 |
| `menus` | 已接入「视图」「窗口」菜单：`slot: 'view'` / `slot: 'window'` 且带 `command` 的贡献追加为菜单项（标题取 `title`，缺省取命令标题），点击经 `runPluginCommand` 执行（懒激活、错误 Toast）；由 `src/plugins/menu-bridge.ts` 维护同步缓存并在注册表变化时重建。其它 slot 与子菜单尚未消费。 |
| `statusBar` | 注册表已支持（含自动 id、声明式合并）；尚无状态栏 UI 消费。 |
| `inspector.sections`、`data.types`、`file.editors`、`canvas.tools`、`canvas.overlays`、`importers`、`exporters`、`validators`、`project.templates`、`themes`、`runtime.commands`、`runtime.plugins`、`runtime.systems` | 契约与注册表已支持存储/查询/作用域回收；编辑器消费与运行时迁移属于后续阶段。 |

注册语义（`ExtensionRegistry`）：

- 同一扩展点内 id 唯一；不同插件抢同一 id 抛 `DuplicateContributionError`。后注册的插件在 `addSource` 阶段被判为 `incompatible`，本次已插入的贡献整体回滚。
- 同一插件重复注册同 id 视为替换（旧返回值的 `dispose` 变成 no-op，不会误删新记录）；声明式 → 运行时合并字段。
- 列表排序：`order`/`priority` 升序，其次注册顺序。
- `ctx.register(point, contribution)` 可注册任意扩展点；常用点另有 `ctx.commands.register`、`ctx.views.register`、`ctx.inspector.fields.register`、`ctx.inspector.sections.register`、`ctx.settings.register`、`ctx.menus.contribute(slot, item)`、`ctx.statusBar.contribute(item)`。

### 3.4 `PluginContext` 速查

| 成员 | 说明 |
| --- | --- |
| `ctx.plugin` | `{ id, version, displayName, description, builtin, source, permissions }` |
| `ctx.core` | 宿主提供的核心门面；当前有 `info` 与 `project.summary()`（需 `project:read`） |
| `ctx.commands` | `register` / `execute` / `has` |
| `ctx.views` / `ctx.inspector` / `ctx.menus` / `ctx.statusBar` | 见 3.3 |
| `ctx.settings` | `register(setting)` / `get(settingId)`（读取合并默认值后的对象） |
| `ctx.storage` | 异步 `get/set/delete/keys`；按插件持久化到 `PluginStorageBackend`（编辑器用 localStorage，前缀 `yami.plugins.v1.`） |
| `ctx.i18n` | `addMessages(locale, messages)` / `t(key, params)`；`{name}` 插值，找不到时回退宿主的 `resolveMessage`，再回退 key |
| `ctx.ui` | `notify(message, level)` → 编辑器 Toast |
| `ctx.log` | `info/warn/error` |
| `ctx.on(event, listener)` | 宿主事件：`command:before/after/executed/error`、`settings:changed`，以及宿主外部 `host.emit()` 的事件（如 `project:opened`）；自动随作用域移除 |
| `ctx.register(point, contribution)` | 通用注册入口 |
| `ctx.signal` / `ctx.dispose()` / `ctx.disposed` | 停用信号、主动释放当前作用域、释放状态 |

### 3.5 宿主 `PluginHost` 速查

```ts
const host = new PluginHost({
	editorVersion: '1.0.21',
	coreVersion: '1.0.0',
	createCore: (info, guard) => coreFacade,
	storage: backend,                 // { load(pluginId), save(pluginId, data), remove?(pluginId) }
	getLocale: () => 'zh-CN',
	resolveMessage: (pluginId, locale, key) => string | undefined,
	notify: (pluginId, message, level) => void,
	log: (level, message, error) => void
});
await host.addSource({ manifest, load: () => import(...), builtin, source });
await host.activate(id); await host.deactivate(id);
await host.setEnabled(id, false); await host.reload(id); await host.hotReload(id, module);
await host.uninstall(id, { force }); await host.executeCommand(id, args);
await host.fireActivationEvent('onView:demo.hello.panel');
host.registry.list('views'); host.getSettingValues(pluginId, settingId);
await host.setSettingValue(pluginId, settingId, key, value);
host.subscribe((change) => { /* registered / unregistered / enabled / state / reload / settings / reset */ });
host.emit('project:opened', { name, path });
```

生命周期状态：`inactive → activating → active → deactivating → inactive`，异常进入 `failed`（`error` 保存消息，可 `reload` 重试）；清单/引擎/贡献冲突进入 `incompatible`；`enabled=false` 与 `state` 正交（停用会解除声明式贡献，启用时恢复，想再次运行由激活事件或命令触发）。

## 4. 热更新（HMR）

### 4.1 来源、优先级与加载

- **来源与优先级**：内置（`yami.builtin.welcome`）→ 已安装（`~/.openyami/plugins/<dirId>/<version>/manifest.json`，按版本号数值排序取最高合法版本目录）→ 开发目录（`YAMI_PLUGIN_DIRS`，仅 dev 有效）。同 id 时开发插件覆盖已安装插件；内置 id 不被已安装/开发插件覆盖。
- **生产态（已安装插件）**：主进程在 ready 前注册特权 scheme `yami-plugin`，ready 时用 `protocol.handle` 把 `yami-plugin://<dirId>/<version>/<file>` 映射到 profile 的 `~/.openyami/plugins/<dirId>/<version>/<file>`（拒绝 `.`/`..`/反斜杠并做 realpath 越界与普通文件校验，响应带 JS/CSS/图片等 MIME 与 `access-control-allow-origin: *`）。渲染进程 `src/plugins/installed-plugin-sources.ts` 扫描 profile 目录得到 `entryUrl`/`styleUrl`，宿主以 `import(entryUrl)` 懒加载；`entries.style` 以 `<link rel="stylesheet">` 注入并在卸载时移除。CSP 的 `script-src`/`style-src` 已加入 `yami-plugin:`。
- **共享依赖（生产态）**：编辑器构建额外产出多入口 shared 模块 `assets/shared/{vue,pinia,vue-i18n,plugin-sdk,plugin-sdk-vue,plugin-host,ui-kit}.js`（`preserveEntrySignatures: 'exports-only'`）；插件构建预设把 `vue`、`pinia`、`vue-i18n`、`@yami/plugin-sdk`、`@yami/plugin-sdk/vue`、`@yami/plugin-host`、`@yami/ui-kit` 外置并改写为 `@yami-shared/*`；`vite/plugins/yami-shared-importmap.mts` 在构建期向 `dist/index.html` 注入 import map 指向这些 shared 模块。Vue/Pinia/SDK 保持单实例，安装新插件无需重启或追加 import map。`@yami/core` 尚未成为独立包，暂不在共享清单中。
- **开发态挂载**：环境变量 `YAMI_PLUGIN_DIRS`（`path.delimiter` 分隔）指向插件工程或包含多个插件工程的目录；相对路径依次相对 `process.cwd()`、编辑器根、仓库根解析。
- `vite/plugins/yami-dev-plugins.mts` 在 dev server 启动时发现插件（读 `package.json` 的 `yami.plugin`），把插件目录加入 `server.fs.allow` 与 watcher，并提供虚拟模块 `virtual:yami-dev-plugins`（`[{ id, dir, entryUrl, manifest }]`）。
- 编辑器 `src/plugins/editor-plugin-host.ts` 以 `import(entryUrl)`（`/@fs/...`）懒加载入口；首次加载发生在 `ensureEditorPluginHost()` 被调用时（打开「扩展」窗口、执行命令或触发热更新）。
- 插件源码 `import 'vue'` 等共享依赖通过 `resolve.dedupe: ['vue', 'pinia', 'vue-i18n']` 与别名回到编辑器实例，避免双 Vue / 双 Pinia。

### 4.2 更新粒度

| 修改 | 机制 | 结果 |
| --- | --- | --- |
| 插件内 `.vue` 模板/样式/脚本 | Vue 组件 HMR（Vite 原生，SFC 自接受） | 视图组件原地更新，编辑器会话不变 |
| 插件入口或入口依赖的普通模块 | `yami-dev-plugins` 给入口追加 `import.meta.hot.accept(next => window.dispatchEvent(new CustomEvent('yami:plugin-hot', { detail: { pluginId, module: next } })))`；编辑器在创建宿主时监听 `yami:plugin-hot` 并调用 `host.hotReload(id, next)` | 释放旧作用域 → 用新模块重新激活；成功则移除旧视图/命令并重新挂载，失败则插件 `failed` 并提示，**不静默保留旧实现** |
| manifest（`package.json` 的 `yami.plugin`） | 当前需重启 dev server 重新发现；已激活插件用 `host.reload(id)` 重新激活 | 文档约定 |
| 运行时插件/项目插件 | 未迁移，仍走现有模板构建流程 | 后续阶段 |

跨热重载需要保留的插件私有状态放 `ctx.storage`；视图状态、布局、打开文档属于宿主/核心状态，不在插件模块里。视图由 `Extensions.vue` 按 `viewId` 重新解析注册表组件。

### 4.3 已知回退

`src/components/tools/Extensions.vue` 在插件热重载期间若当前视图属于该插件，会先关闭再在新模块激活后重新解析；属于“重挂视图”而非保留组件内部瞬时状态。`plugin-host` 自 HMR 仍未实现：修改 `packages/plugin-host` 或 `packages/plugin-sdk` 源码仍走整页刷新（与 `hmr-kernel-reload.mts` 的内核策略一致）。

## 5. 插件工程与 CLI

- 模板/示例见 `examples/demo-plugin/`。
- `@yami/plugin-cli`：
  - `dev [--dir]`：设置 `YAMI_PLUGIN_DIRS` 后启动 `pnpm -F @yami/editor dev`。
  - `build [--dir]`：解析插件目录的 `vite` / `@vitejs/plugin-vue`（插件自身依赖优先，缺失时回退到编辑器依赖），以 `configFile: false` 调用 Vite 库模式；把共享依赖外置并改写为 `@yami-shared/*`；产物 `dist/editor.js`、`dist/chunks/*`、`dist/editor.css`、`dist/manifest.json`（含 `entries.style`）。
  - `verify [--dir]`：校验 manifest 字段、入口与样式入口存在、入口内没有未共享的裸模块导入，并输出 raw/gzip 体积。
  - 预设也可在独立工程 `vite.config.ts` 中直接 `plugins: [vue(), yamiPlugin()]`。
- **安装（当前）**：把构建产物 `dist/` 复制到 `~/.openyami/plugins/<id>/<version>/`，重启（或重新打开）编辑器后由宿主发现，在「窗口 → 扩展」中管理；不提供图形化安装器、zip `pack`、签名与仓库索引（见第 8 节）。

## 6. 编辑器集成

- 菜单「窗口 → 扩展」→ `Window.openWith('extensions')`（`tool-window-loaders.ts` 注册 `extensions`，按需懒加载 `components/tools/Extensions.vue`）。
- 菜单「窗口 → 命令面板」→ `Window.openWith('commandPalette')`（`components/tools/CommandPalette.vue`）：输入框实时筛选所有已注册命令（标题/标识/分类/插件名），`↑/↓` 选择、`Enter` 运行（必要时懒激活插件）、`Esc` 关闭，底部展示返回值或错误。
- 插件菜单注入：`src/plugins/menu-bridge.ts` 缓存 `menus` 贡献并提供 `appendPluginMenuItems(items, slot)`；`title/menu-bar.ts` 的「视图」菜单追加 `slot: 'view'`、`window` 菜单追加 `slot: 'window'` 的插件项，菜单打开时同步读取缓存，无需等待异步加载。桥在项目打开（`editor-hooks.ts` 的 `onPluginLoad`）与扩展窗口打开时启动，并订阅注册表变化实时重建。
- 窗口左侧为插件列表（状态、版本、内置/开发标记、错误摘要），右侧页签：概览（启停/重载/移除、来源、激活事件、权限、贡献计数、诊断）、视图（列出 + 打开渲染）、命令（执行并显示返回值/错误）、检查器字段、设置（按 schema 生成表单）。
- 启用/停用偏好持久化：`localStorage['yami.plugins.v1.enabled']`，插件首次注册后按偏好调用 `host.setEnabled(id, false)`；`PluginHost.subscribe` 监听 `enabled` 变更并写回。
- 内置插件 `yami.builtin.welcome`：声明式视图/命令/设置/菜单 + 运行时注册 `BuiltinWelcome.vue` 与命令 `yami.builtin.about`，用于 dogfooding 与验证能力门面；「窗口」菜单出现 `Extension Host Info`。
- 已安装插件：`src/plugins/installed-plugin-sources.ts` 在 Electron 渲染进程（`window.__nodeRequire` 存在）下扫描 `~/.openyami/plugins`，按版本号数值排序选择最高合法版本，生成 `yami-plugin://` 入口/样式 URL；`editor-plugin-host.ts` 将已安装插件注册进宿主并注入样式，管理器徽标区分「内置 / 已安装 / 开发」。生产态不提供 HMR。
- `src/plugins/editor-core-facade.ts`：`info = { editor: EDITOR_HOST_VERSION, core: CORE_HOST_VERSION, pluginApi }`（编辑器版本由构建/测试期 `define: __YAMI_EDITOR_VERSION__` 注入，取自 `package.json`）；`project.summary()` 需 `project:read`，从 `Editor.state/config.project` 返回 `{ open, name, path }`。
- 项目事件：`editor-hooks.ts` 的 `onPluginLoad` 调用 `notifyProjectOpened()`；`services/project/project.ts` 的 `saveProject` 末尾调用 `notifyProjectSaved()`；`services/project/close.ts` 的 `close` 末尾调用 `notifyProjectClosed()`（仅宿主已创建时派发，不因关闭而初始化宿主）。`notifyProjectOpened` 会确保宿主已创建（`onStartup` 插件先于事件激活），并向插件派发 `project:opened/saved/closed`。

## 7. 测试与验证

| 范围 | 位置 / 命令 |
| --- | --- |
| SDK：manifest/semver/scope | `packages/editor/src/plugins/__tests__/plugin-sdk.spec.ts` |
| 宿主：生命周期/依赖/热重载/权限/设置/存储/i18n/事件 | `packages/editor/src/plugins/__tests__/plugin-host.spec.ts` |
| 编辑器集成：内置插件、能力门面、菜单桥、项目事件、HMR 桥 | `packages/editor/src/plugins/__tests__/editor-plugin-host.spec.ts` |
| 已安装插件发现：版本排序、入口/样式 URL、桥缺失回退 | `packages/editor/src/plugins/__tests__/installed-plugin-sources.spec.ts` |
| Vite 开发插件：发现、虚拟模块、HMR 边界注入、别名解析 | `packages/editor/main/__tests__/yami-dev-plugins.spec.ts`（node 项目） |
| 示例插件构建/校验 | `node packages/plugin-cli/bin/yami-plugin.mjs build --dir examples/demo-plugin && node packages/plugin-cli/bin/yami-plugin.mjs verify --dir examples/demo-plugin` |

既有门禁照常：`pnpm typecheck`、`pnpm -F @yami/editor typecheck:vue`、`pnpm lint`、`pnpm i18n:guard`、`pnpm -F @yami/editor test`、`pnpm e2e`。

## 8. 未完成与后续阶段（按原方案）

1. **编辑器消费扩展点（剩余）**：快捷键绑定、检查器字段与区块渲染、布局引擎（可停靠视图、停用占位）、状态栏、主题与图标；`menus` 的其它 slot/子菜单/分隔符。
2. **已安装插件分发（剩余）**：图形化安装/更新/卸载（zip 解压、manifest/hash/engines 校验、原子替换与回滚）、`plugin-cli pack`、签名与仓库索引；当前为手动复制目录 + 启动时扫描发现。
3. **项目插件/运行时迁移**：JSDoc 适配 `RuntimePluginSchema`、参数 schema 与字段渲染器复用、`runtime.commands`/`runtime.plugins` 消费、运行时插件打包与导出、`packages/plugin-host` 与 SDK 卸载行为对齐。
4. **HMR 收尾**：`plugin-host`/`plugin-sdk` 自身热替换或会话保留刷新；manifest 变更无需重启；多视图实例状态保留。
5. **安全与性能**：`contextIsolation` 迁移、类型化 IPC 网关替代插件侧任何 Node 通路、体积/激活/启动基线门禁；第三方不可信插件沙箱评估。
6. **文档与脚手架**：`create-yami-plugin` 交互式脚手架、作者指南站点化、扩展点参考生成。
