# Yami RPG Editor —— 项目介绍 · 技术栈

> 本文只写两件事：**项目介绍**与**技术栈**。
> 迁移阶段清单、逐轮沿革与遗留债清单已按收尾流程删除 —— 需要原文看 `git log -- xr.md`。
> 度量与门禁的**单一真源永远是脚本本身**，本文里的版本号只是快照。

---

## 一、项目介绍

### 1.1 这是什么

**Yami RPG Editor** —— Electron 桌面端的 RPG 编辑器（游戏《Yami RPG》的配套工具）。
以「场景 / 界面 / 动画 / 粒子 / 调色板」为中心的 2D 游戏数据编辑器，附带工程管理与导出。

渲染进程原先是一套**无框架**架构：手写 HTML 片段（200+ partial）+ 43 个 CustomElements +
`export const X = { … }` 的单例对象字面量 + 挂在 `window` 上的自定义事件总线 + 大量全局原型扩展。
2026-08 起做了彻底的框架迁移，现在是 **Vue 3 + Pinia** 的单页多面板应用（页面切换由布局管理器
控制，不引入 vue-router）；上面那些旧结构已全部拆除，其中 `src/legacy/`（486 文件 / 9.7 万行）
整体平移到 `src/` 的分层里。

### 1.2 分层模型

```
Vue 视图层（SFC + <template>）            ← 200+ HTML partial 1:1 迁入
Pinia stores（响应式状态 + actions）       ← 状态唯一真源
Composables（可复用逻辑）
Services（无状态 IO / IPC / 文件系统 / project）
引擎层 engine/**（WebGL / Canvas / 布局 / 场景 / 粒子 / 调色板）  ← 只认数据，不认单例
ui-kit（独立包的通用 / 业务组件）
```

### 1.3 工作区（pnpm monorepo）

| 包                         | 作用                                                                     |
| -------------------------- | ------------------------------------------------------------------------ |
| `packages/editor`          | 编辑器应用（Electron 主进程 + 渲染进程），主产物（`2D Game Editor`）      |
| `packages/ui-kit`          | 跨项目通用组件库（纯 Vue 契约，CSS Module + design tokens）               |
| `packages/plugin-sdk`      | 扩展插件 SDK（manifest / 扩展点契约 / Scope，无框架依赖）                   |
| `packages/plugin-host`     | 扩展宿主内核（生命周期 / 依赖 / 热重载 / 注册表 / 设置 / 能力门面）         |
| `packages/plugin-cli`      | 插件工程 CLI 与 Vite 预设（dev / build / verify，共享依赖外置）            |
| `packages/template-arpg`   | ARPG TS 游戏项目模板（多语言）                                            |
| `packages/export-electron` | Player 应用壳子包（electron-vite），游戏部署 / 导出用                     |
| `packages/script`          | 脚本骨架模板                                                             |

```
yami-rpg-editor/                        # 仓库根（工作区 monorepo）
├── packages/
│   ├── editor/
│   │   ├── main/                       # Electron 主进程：main / preload / ipc-handlers /
│   │   │                               #   window-manager / window-registry / apk / log
│   │   ├── src/                        # 渲染进程源码
│   │   │   ├── main.ts / App.vue / AppShell.vue
│   │   │   ├── main/                   # 单例编排：initialize / startup / register / editor-hooks
│   │   │   ├── stores/                 # Pinia stores（状态真源）
│   │   │   ├── components/             # 面板 / 弹窗 / inspector 页面族 SFC
│   │   │   ├── composables/            # 可复用逻辑（useXxxPage / useXxxWindow / 命令 schema）
│   │   │   ├── engine/                 # 引擎域：webgl / layout / ui / scene / particle / palette
│   │   │   ├── services/               # 无状态 IO / IPC / 文件系统 / project
│   │   │   ├── inspector/ tools/ commands/ scene/ animation/ particle/ palette/ file/
│   │   │   ├── i18n/ localize/         # vue-i18n 唯一真源 + 兼容层
│   │   │   └── utils/ types/ constants/ events/ module/ directives/ plugin/
│   │   ├── Project/                    # 运行期资源：index.html / scss / jsons / Templates / global.d.ts
│   │   ├── vite/plugins/               # 构建插件（静态资源拷贝 / dev middleware / monaco 懒加载修复）
│   │   └── dist/ dist-electron/        # 构建产物
│   ├── ui-kit/                         # components/{basic,business} + composables / styles / theme / utils
│   └── template-arpg/  export-electron/  script/
├── scripts/                            # 门禁与工具（text-integrity / workflows-check …）
└── .github/workflows/ci.yml            # CI：门禁 / 测试 / 构建 三个 job
```

### 1.3.1 扩展插件平台（2026-12）

编辑器只保留「扩展」概念：`@open-yami/plugin-sdk` + `@open-yami/plugin-host` + `@open-yami/plugin-cli` 的 manifest v2 通过 `kind` 支持 `editor` / `runtime` / `command` / `script` 多类型插件，`runtime` / `command` / `script` 必须声明 `template`（如 `template-arpg`）并贡献 `runtime.plugins` / `runtime.commands` / `runtime.scripts`；指令注册沿用 `commands` / `runtime.commands` 现有方式。原「插件」窗口（F9）与「指令」窗口（F10）、`src/plugin` JSDoc 解析与旧插件 manifest 全部移除，旧版插件无法运行。模板插件工程统一为 minimal 模板写法（`src/index.ts` 使用 `definePlugin`，`activate(ctx)` 中通过 `ctx.register` 注册运行时贡献，同时保留 `dist/editor.js` 编辑器入口与单一语言无关的模板负载；插件源码目录为 `src/`（编辑器扩展 + 内置 `i18n.ts`）、`runtime/`（运行时脚本）、`assets/`（模板资源），构建时按 manifest `script` 路径生成 `dist/template/Assets/Extensions/<plugin>/...`，不再使用插件内 `template/Assets/Extensions/...` 多级目录；元数据本地化使用扩展内置 i18n：`src/i18n.ts` 消息表经 `ctx.i18n.addMessages` 注入并在注册贡献时用 `ctx.i18n.t` 取词，键名由 manifest 贡献声明的 `i18nKey` 命名空间或 `titleKey` / `descriptionKey` / 参数/选项键名显式确定（不携带 GUID），插件仓库不再按 `zh-CN` / `en-US` 拆分）；模板运行时脚本也统一为扩展写法 `export default definePlugin({ name, activate(ctx) { ctx.register('script', { ... }) } })`，运行时 `Data.loadScripts` 通过全局 `definePlugin`/脚本适配器实例化并拒绝旧 `class implements Script<T>` 脚本；模板构建生成 `Data/runtime-plugins.json`，模板运行时据此注入脚本参数与指令/脚本元数据，编辑器「扩展 → 运行时」页的启停与参数修改写回 `Data/plugins.json` / `Data/commands.json`，形成扩展驱动的统一运行时行为。编辑器入口为菜单「窗口 → 扩展」与「窗口 → 命令面板」，支持声明式贡献、懒激活、运行时停用/移除与开发态 HMR；扩展窗口各贡献页签按当前选中的插件筛选展示。`template-arpg` 的插件已作为根 pnpm workspace 的 `plugins/*` monorepo 成员维护，模板构建按 `yami.plugins` 注入；`packages/template-arpg` 不再内置插件脚本。示例工程见 `examples/basic-plugin`（新增面板与命令的基础扩展示例）。

---

## 二、技术栈

### 2.1 一览（2026-09-26 实测解析版本）

| 层       | 选型                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------- |
| 构建     | Vite 8.3.0（+ Rolldown）、`@vitejs/plugin-vue` 6.0.9、`vite-plugin-electron`、`vite-plugin-vue-devtools` |
| 语言     | TypeScript 6.0.3（catalog；`strict: true` 全开）                                                     |
| 规范     | oxlint 1.83.0 + oxfmt 0.60.0，另有 `oxlint-tsgolint` 与 `vue-tsc` 3.3.11 增量门禁（`typecheck:vue`）  |
| 宿主     | Electron 43.2.0（catalog），`nodeIntegration: true`、`contextIsolation: false`                        |
| 框架     | Vue 3.6.0-rc.9 + Pinia 4.0.3                                                                        |
| 测试     | vitest 4.1.11 + jsdom 30.1.0 + `@vue/test-utils` 2.5.1                                               |
| 编辑器内核 | monaco-editor 0.55.1（按需动态 import，不进主包）                                                     |
| 国际化   | vue-i18n 11.4.12（唯一真源 + 兼容层 `Local.get/createGetter/getLabel`）                               |

> 版本口径以 `package.json` / `catalog` 与实际解析结果为准；上表是一次实测快照，不是承诺。

### 2.2 技术选型

| 层                  | 选型                                   | 理由                                                                 |
| ------------------- | -------------------------------------- | -------------------------------------------------------------------- |
| 视图框架            | Vue 3                                  | 模板语法最接近既有 HTML partial；单文件组件即页面/面板               |
| 状态管理            | Pinia                                  | 单例对象 → store 的自然映射；devtools 友好                            |
| 构建工具            | Vite 8                                 | Vue 插件 + Electron 双入口 + 分包懒加载                              |
| 语言                | TypeScript                             | 全量 strict；`tsc` 与 `vue-tsc` 两道门禁                              |
| 路由                | **不引入 vue-router**                  | 编辑器是单页多面板应用，页面切换由布局管理器控制                       |
| Electron 集成       | `vite-plugin-electron`                 | 主进程/渲染进程单一构建配置                                          |
| 渲染进程裸说明符    | 仓库内插件 `electron-renderer-resolve` | 把 `electron` / `node:fs` 等桥接到 `window.__nodeRequire`，不再依赖第三方 renderer 插件 |
| 组件库              | `@open-yami/ui-kit`（工作区包）             | 纯 Vue 契约（`defineModel` + props/emits）；dev 走源码 alias，prod 走包 exports |
| **alias**           | **`@app`（非 `@vue`）**                | 避免与 `@vue/runtime-dom` 包子路径冲突                                |

### 2.3 依赖（`packages/editor`）

```
dependencies:
  vue / pinia / vue-i18n / monaco-editor        # 框架 · 国际化 · 编辑器内核
  axios / koa / fs-extra / mime-types           # 网络 · 内置 web server · 文件系统
  exceljs / xml2js / yauzl / archiver           # 表格 · 工程数据 · 压缩包
  markdown-it / qrcode / sharp / uglify-js      # 文档渲染 · 二维码 · 图像 · 压缩
  steamworks.js                                 # 平台集成
devDependencies:
  vite / @vitejs/plugin-vue / vue-tsc / vitest / jsdom / @vue/test-utils
  electron / vite-plugin-electron / electron-builder
  oxlint / oxlint-tsgolint / oxfmt
```

### 2.4 常用命令

| 想知道什么                                             | 跑什么                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| 覆盖率台账（按目录行覆盖率，只许降）                    | `pnpm coverage` · `pnpm coverage:gate` · `pnpm coverage:check`   |
| 真机冒烟（起 Electron 跑黄金路径；独立 workflow）       | `pnpm e2e` · `pnpm e2e:fast` · `pnpm e2e:selftest`               |
| 类型 / 规范 / 格式                                     | `pnpm typecheck` · `pnpm lint` · `pnpm format:check`             |
| 测试                                                   | `pnpm -F @open-yami/editor test` · `pnpm -F @open-yami/ui-kit test`        |
| 文本污染                                                | `pnpm text:check`                                                |
| 开发 / 构建                                            | `pnpm dev` · `pnpm build:vite`                                   |

详细的门禁清单与 CI 定义见 `scripts/`、`.github/workflows/ci.yml`（必跑）与 `.github/workflows/{e2e,coverage}.yml`（真机 / 覆盖率，独立演练），协作约定见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
