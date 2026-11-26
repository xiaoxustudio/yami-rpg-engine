# 贡献指南

首先，感谢您对 [yami-rpg-editor 社区版](https://github.com/Open-Yami-Community/yami-rpg-editor) 的贡献！

## 贡献方式

1. Fork 本仓库
2. 创建您的特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交您的改动 (`git commit -m 'Add some AmazingFeature'`)
4. 将您的改动记录提交到远程仓库 (`git push origin feature/AmazingFeature`)
5. 打开一个 Pull Request

## 开发规范

本仓库是 **pnpm workspace monorepo**。根目录只做脚本转发与工程配置，代码在 `packages/` 下。

```shell
pnpm install      # 安装（lockfile 已入库，CI 用 --frozen-lockfile）
pnpm dev          # 开发（Vite dev server + Electron）
pnpm start:prod   # 先构建再以生产模式启动
```

**改动放哪里**

- 编辑器功能 → `packages/editor/src`（Vue 3 + Pinia + TS）
- 通用组件 / 元素 API → `packages/ui-kit/src`（`components/basic` 与 `components/business`）
- 游戏模板与运行时 → `packages/template-arpg`
- 迁移台账与门禁脚本 → `scripts/`

**样式**

- 组件样式写在组件自己的 `<style module>` 里；ui-kit 里需要全局类名兜底时用 `:global(:where(…))`（特异性归零，编辑器 CSS 永远胜出）。
- 编辑器全局样式放 `packages/editor/Project/css/` 下对应的模块文件；`packages/editor/Project/index.css` 是**手动维护**的入口（`@import` 聚合 ui-kit 与 `Project/css/`），新增模块后必须在此补上 `@import`。
- 配色必须同时支持**亮色**与**暗色**：优先用 design token（ui-kit 的 `--ym-*`；编辑器 `Project/css/` 里已有变量），不要写死颜色值。

**注释**

- 只在**需要**的地方注释；不要每行或每几行一个注释。
- 本仓的注释文化是**记「纯函数」**：不要写为什么必须这么写、为什么不能用那种写法、哪次实测踩过什么坑。不要写「我改过这里」这类过程路标 —— 阶段代号（`P1b` / `M4` / `第 N 轮`）一旦所在文件被搬运就会变成**错误坐标**。
- `pnpm text:check` 会拦下「注释被写坏」的形态（控制字符吃字、代码被吞进 `//` 注释、整段注释被复制进自己）。这类污染**语法合法**，`tsc` / `oxlint` 都看不见。

**多语言**

社区版维护 `中文` 与 `english` 两个版本：改动涉及文案时，请同时确认 `packages/template-arpg/languages/zh-CN`、`packages/template-arpg/languages/en-US` 与编辑器语言包都正确。

编辑器语言包按组件命名空间拆分（每种语言两份数据）：

- `Project/Locales/<lang>.<alias>.json`：入口，放 `properties` 与**不能延迟到完整加载**的组件键（`[confirm]` 这类不在 `template-localized.ts` 里的静态本地化键）；
- `Project/Locales/<lang>/components.<ns>.json`：组件文案分片。`ns` = 组件 id 的第一个 `-` 前段（`setList-operand` → `setList`）。加载语言时并行读入口 + 全部分片、在内存里**一次合并**，运行期不再 `mergeLocaleMessage`（逐片 merge 会让所有 `t()` 消费者重渲染，250+ 窗口时直接卡死渲染进程；分片收益在文件布局与 diff，不在运行期懒加载）。

新增/修改文案时，键写进对应 `components.<ns>.json`（入口键才写入口文件）；`pnpm run i18n:guard` 会把**入口 + 全部分片**聚合成每种语言的 key 集合再比对，并校验分片文件名与内部 id 的命名空间一致、id 不重复。需要从旧单文件语言包重新拆分时跑 `node scripts/oneoff/i18n-split-locales.mjs`（加 `--check` 只校验不写盘）。

**元素契约：控件用 `{ root, api }`，列表用句柄**（元素上不再挂方法）

现状真源是脚本，本文不写会过期的数字：

```shell
node scripts/migration-ledger.mjs                    # 棘轮：各轴读数与基线
node scripts/element-host-inventory.mjs [--json]     # 宿主类型 / 工厂 / YamiElement 站点分类
```

- **控件**：`create*Element()` 返回 `ControlPair<Api>`（`{ root, api }`，见 `utils/control-pair.ts`）。
  `root` 只用于 append / 测量 / 事件挂载；方法一律从 `api` 取。组件路径用 `defineExpose(api)`。
- **列表**：能力在句柄（`TreeListHost` 等），元素经 `treeListOf(el)` / `createTreeListHandle(el)` 取句柄；
  `createTreeListElement()` 返回 `{ root, api: handle }`。
- **元素数据与列表配置**（`elementDataOf` / `getListConfig`）仍按元素作 key；句柄只是门面。
- 元素上可以保留**同名状态视图**（`dataValue`、`elements` 等）供既有读取方使用，但**不得再挂方法**。

迁移顺序固定：**attach 返回 api 对象 → 工厂返回 pair → 组件/spec**。反过来会出现「pair 的 api 其实是元素」，
运行期方法全 `undefined`，且编译期看不出来。

- ⚠️ **box 工厂与 var 工厂必须同一批迁**：`number-box` / `text-box` 的返回同时是 `number-var` / `string-var` 的输入。
- ⚠️ **参数双变**：窗口补挂面用方法语法声明（`copy?(item?: unknown): void`），赋值端的域签名不用逐个改写；
  需要收窄宿主成员时用 `Omit<TreeListHost, ...>`，不要 `as unknown as` / `as never`。
- ⚠️ **vitest 断言坑**：`expect(句柄).toBe(元素)` 失败时深打印 `__cssModules` Proxy 会抛
  `Cannot convert a Symbol value to a string`（栈里只有 CSS module 一帧）；正确断言是
  `expect(list?.element).toBe(handles.list)`。
- ⚠️ **改名当清零**：`element-api-attach` 只认 `attachApi(` / `attachElementApi(` 两个名字，改名后该轴恒读 0。
  判据必须同时看 `element-host-inventory.mjs` 的工厂段，不能只看轴。
- ⚠️ **不为降轴写别名或双重断言**：`type X = YamiElement` 只是把站点搬家；`as unknown as` 会把
  「这里其实要宿主方法」变成运行期 `undefined`。

**未完成**：`page-manager` / `command-list` / `menu-list` 三个宿主组件仍把方法挂在元素上（工厂无生产消费方调用）；
改造需要动 layout 引擎数据模型或把 attach 整体对象化，属独立计划项。
`select-list` / `scroll-bar` / `radio-box` / `nav-bar` / `drag-hint` / `tree` 已完成 pair 或句柄化。

## 目录详解

```
yami-rpg-editor/
├── packages/
│   ├── editor/              # @yami/editor 编辑器
│   │   ├── src/             #   渲染进程（Vue 3 + Pinia + TS）
│   │   ├── main/            #   Electron 主进程（main.ts / preload.ts / apk.ts / IPC / services）
│   │   ├── Project/         #   运行期资源：Locales 多语言 / Fonts / Images / css + index.css / commands.json / default.json / global.d.ts / Templates
│   │   ├── index.html       #   渲染页面（手写，含 electron 等模块的 importmap 垫片）
│   │   ├── vite/plugins/    #   构建插件（静态资源拷贝、dev middleware、electron 解析、monaco 懒加载修复）
│   │   └── extension/       #   外部 Browser 插件目录（运行时扫描）
│   ├── ui-kit/              # @yami/ui-kit 通用组件库（components/basic + business、theme tokens、playground）
│   ├── template-arpg/       # 游戏模板（runtime 运行时 + languages/{zh-CN,en-US}）
│   ├── export-electron/     # @yami/export-electron 播放器壳子（游戏部署依赖）
│   └── script/              # 游戏侧脚本模板
├── scripts/                 # 迁移台账、门禁与一次性工具（见下）
├── .github/workflows/       # ci.yml（门禁 / 测试 / 构建）+ release.yml（tag 触发打安装包并发 Release）
└── xr.md                    # 重构方案与阶段记录（唯一的总路线图）
```

**`scripts/` 里哪些是门禁（会进 CI，别乱改口径）**

| 脚本                       | 作用                                                                       |
| -------------------------- | -------------------------------------------------------------------------- |
| `migration-ledger.mjs`     | 跨轴迁移总账 + 棘轮（**数字真源**，基线 `migration-ledger-baseline.json`） |
| `lib/self-test.mjs`        | 台账口径自证（零依赖、零子进程；新增口径必须先在这里塞「故意写错」的样本） |
| `check-text-integrity.mjs` | 文本污染门禁（口径 `lib/text-integrity.mjs`）                              |
| `docs-check.mjs`           | 文档一致性（文档里的包脚本 / 相对链接 / `node scripts/x` 引用必须存在）    |
| `dom-guard.mjs`            | DOM 迁移矩阵（人读明细，落盘 `dom-migration-tracker.md`，属生成物）        |
| `event-surface.mjs`        | 事件面报表（自定义事件、单侧事件、内联匿名监听）                           |
| `global-types-audit.mjs`   | `global.d.ts` 全局类型增强审计（接口块应为 0）                             |
| `stale-exemptions.mjs`     | 陈旧豁免注释（应为 0）                                                     |
| `i18n-skip-list.mjs`       | 生成 `src/localize/template-localized.ts`（生成物，勿手改）                |

元素宿主的现状盘点**不在 CI 里**（它是人读报表，不是棘轮）：`node scripts/element-host-inventory.mjs` 列出宿主类型、宿主工厂的生产消费方，以及 `YamiElement` 站点的 A/B 分类，用法见上文「元素契约」。

其余（`any-hatch-*`、`null-cast-*`、`lazy-slot-*`、`audit-ui-slots`、`element-registry-migrate`、`element-ref-annotate`、`smoke-layout`）是**一次性 codemod / 探针**，任务已完成，只在需要复现当时的做法时参考。元素契约迁移的四个工具（`control-refs-codemod`、`audit-migrated-controls`、`audit-expose-vs-attach`、`fix-relate-targets`）放在 `scripts/oneoff/`，用法见上文「元素契约迁移」一节。