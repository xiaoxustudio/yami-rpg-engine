# 贡献指南

感谢你为 [yami-rpg-editor 社区版](https://github.com/xiaoxustudio/yami-rpg-engine) 贡献代码。

本仓库是 **pnpm workspace monorepo**：根目录只负责脚本转发与工程配置，真正的代码都在 `packages/` 下。

**目录**

1. [5 分钟上手](#1-5-分钟上手)
2. [提交改动](#2-提交改动)
3. [代码放哪里](#3-代码放哪里)
4. [目录结构](#4-目录结构)
5. [代码规范](#5-代码规范)
6. [门禁与测试](#6-门禁与测试)
7. [发布](#7-发布)
8. [已知待办](#8-已知待办)

---

## 1. 5 分钟上手

环境：**Node 24 + pnpm 12**（版本由 `packageManager` 锁定，CI 同为 Node 24）。

```shell
pnpm install          # 安装依赖（lockfile 已入库，CI 用 --frozen-lockfile；同时会装好 git 钩子）
pnpm dev              # 编辑器开发：Vite dev server + Electron
pnpm dev:ui           # 组件库 playground（只调 ui-kit 时用它）
```

常用检查：

| 目的             | 命令                              |
| ---------------- | --------------------------------- |
| 编辑器单元测试   | `pnpm -F @open-yami/editor test`       |
| 组件库单元测试   | `pnpm -F @open-yami/ui-kit test`       |
| 类型检查         | `pnpm typecheck`                  |
| 生产构建（不打包）| `pnpm build:vite`                 |
| 先构建再以生产模式启动 | `pnpm start:prod`          |

> 首次 `pnpm install` 会通过 husky 安装 `pre-commit`（lint-staged）与 `commit-msg`（commitlint）钩子。
> 如果提交时提示钩子无法执行，请用系统 Git（Git for Windows）而不是某些工具链自带的 git。

## 2. 提交改动

1. Fork 仓库，从 `main` 拉一个特性分支，例如 `feature/AmazingFeature`。
2. 提交前先在本地跑一遍你改动相关的检查（见 [第 6 节](#6-门禁与测试)）。
3. 向 `main` 发起 Pull Request，描述里写清「改了什么 / 为什么 / 怎么验证」。

**提交信息格式**：`type(scope): subject`，正文换行列出本次改动要点。默认用英文。

```
fix(resources): gate installs on the resource's minEditorVersion

- read minEditorVersion from the zip manifest on both install paths
- warn and continue by default; a setting can reject instead
```

允许的 `type`：`feat` `fix` `docs` `style` `refactor` `perf` `test` `chore` `revert` `ci` `build` `update`。
`commit-msg` 钩子会校验；正文每行不超过 100 字符。

## 3. 代码放哪里

| 想改的东西                | 位置                                                            |
| ------------------------- | --------------------------------------------------------------- |
| 编辑器界面与业务逻辑      | `packages/editor/src`（Vue 3 + Pinia + TS）                     |
| Electron 主进程 / IPC     | `packages/editor/main`                                          |
| 运行期静态资源与语言包    | `packages/editor/Project`                                       |
| 通用组件 / 元素 API       | `packages/ui-kit/src`（`components/basic` + `components/business`） |
| 游戏模板与运行时          | `packages/template-arpg`                                        |
| 播放器壳（部署依赖）      | `packages/export-electron`                                      |
| 游戏侧脚本模板            | `packages/script`                                               |
| 门禁与工具脚本            | `scripts/`                                                      |

三条边界规则：

- **依赖是单向的**：编辑器依赖 `@open-yami/ui-kit`；不要把编辑器专属逻辑塞进组件库。
- **改公共导出要全仓确认**：重命名或删除 `ui-kit` 的导出后，先 `grep` 所有调用方再动手。
- **构建版本不能随手统一**：`export-electron` 固定 Vite 7（`electron-vite@5` 的 peer 上限是 `^7`），
  其余包用 Vite 8。**不要把 Vite 收进 catalog**，统一即 peer 冲突。

## 4. 目录结构

```
yami-rpg-editor/
├── packages/
│   ├── editor/              # @open-yami/editor 编辑器
│   │   ├── src/             #   渲染进程（Vue 3 + Pinia + TS）
│   │   ├── main/            #   Electron 主进程（main / preload / apk / IPC / services）
│   │   ├── Project/         #   运行期资源：Locales 多语言 / Fonts / Images / scss + index.scss / commands.json / default.json / global.d.ts
│   │   ├── index.html       #   渲染页面（手写，含 electron 等模块的 importmap 垫片）
│   │   ├── vite/plugins/    #   构建插件（静态资源拷贝、dev middleware、electron 解析、monaco 懒加载修复）
│   │   ├── vitest.setup.ts  #   渲染进程测试的全局环境（含 electron stub）
│   │   └── extension/       #   外部 Browser 插件目录（运行时扫描）
│   ├── ui-kit/              # @open-yami/ui-kit 通用组件库（components/basic + business、theme tokens、playground）
│   ├── template-arpg/       # 游戏模板（runtime 运行时 + languages/{zh-CN,en-US}）
│   ├── export-electron/     # @open-yami/export-electron 播放器壳子（游戏部署依赖）
│   └── script/              # 游戏侧脚本模板
├── scripts/                 # 门禁与工具（见第 6 节）
├── .github/workflows/       # ci.yml（门禁 / 测试 / 构建）+ release*.yml（tag 触发的发布线）
└── xr.md                    # 重构方案与阶段记录（唯一的总路线图）
```

## 5. 代码规范

### 5.1 注释

- 只在**需要**的地方写注释，不要每隔几行来一条。
- 注释只描述「这段代码做什么」。不要写「为什么必须这么写」「哪次踩过什么坑」，也不要留 `P1b` / `M4` / `第 N 轮`
  这类阶段代号——文件一旦被搬运，它们就是错误坐标。
- `pnpm text:check` 会拦下「注释被写坏」的形态（控制字符吃字、代码被吞进 `//`、
  整段注释被复制进自己）。这类污染**语法合法**，`tsc` 和 `oxlint` 都看不见。

### 5.2 样式

- 样式统一使用 Dart Sass（`sass`）的 SCSS 语法，跨文件复用只允许 `@use` / `@forward`，不要使用已弃用的 Sass `@import`。
- 共享样式层位于 `packages/ui-kit/src/styles/`：`abstracts/`（变量、函数、mixin）、`tokens/`（设计 token 输出 `:root` / `:root.dark`）、`base/`（字体、重置、滚动条、动画）、`components/`（基础组件样式块），入口是 `index.scss`。
- 编辑器全局样式按模块放在 `packages/editor/Project/scss/`（`base/` 与 `modules/`）；`Project/index.scss` 是**手动维护**的入口，新增模块后必须在这里补 `@use`。
- 组件样式写在组件自己的 `<style module lang="scss">`（ui-kit）或 `<style lang="scss">`（editor）里；ui-kit 需要全局类名兜底时用
  `:global(:where(…))`（特异性归零，编辑器 CSS 永远胜出）。
- 配色必须同时支持**亮色**与**暗色**：优先用 design token（ui-kit 的 `--ym-*`、
  `Project/scss/` 里已有的变量），不要写死颜色值。
- 外部工程消费 `@open-yami/ui-kit` 时，除了 `import { YMButton } from '@open-yami/ui-kit'`，
  还必须**单独** `import '@open-yami/ui-kit/style.css'`——tokens、基础样式与组件 SFC 样式都在这个文件里，
  漏引会「有结构没样式」。

### 5.3 多语言

社区版维护**中文**与**英文**两份内容。改动涉及文案时，请同时确认
`packages/template-arpg/languages/{zh-CN,en-US}` 与编辑器语言包。

编辑器语言包按组件命名空间拆分，每种语言两份数据：

- `Project/Locales/<lang>.<alias>.json`：**入口**，放 `properties` 与不能延迟加载的组件键
  （如 `[confirm]` 这类不在 `template-localized.ts` 里的静态键）。
- `Project/Locales/<lang>/components.<ns>.json`：组件文案**分片**。`ns` 取组件 id 第一个 `-` 之前的部分
  （`setList-operand` → `setList`）。

加载语言时会并行读完入口 + 全部分片，在内存里**一次合并**，运行期不再 `mergeLocaleMessage`。
（逐片 merge 会让所有 `t()` 消费者重渲染，250+ 窗口时直接卡死渲染进程；分片的价值在文件布局与 diff，
不在运行期懒加载。）

新增文案的步骤：先判断键属于入口还是分片 → 写进对应文件 → 跑 `pnpm run i18n:guard`。
该门禁会把入口 + 全部分片聚合成每种语言的 key 集合再比对，并校验分片文件名与内部 id 的命名空间一致、id 不重复。

`packages/editor/src/localize/template-localized.ts` 是**生成物，勿手改**；
改完 SFC 里的静态文案用法后，用 `node scripts/i18n-skip-list.mjs` 重新生成。

### 5.4 元素契约：控件用 `{ root, api }`，列表用句柄

原则：**元素上不再挂方法**。

- **控件**：`create*Element()` 返回 `ControlPair<Api>`（`{ root, api }`，定义见
  `packages/ui-kit/src/utils/control-pair.ts`）。`root` 只用于 append / 测量 / 事件挂载；
  方法一律从 `api` 取；组件路径用 `defineExpose(api)`。
- **列表**：能力在句柄（`TreeListHost` 等）。元素经 `treeListOf(el)` / `createTreeListHandle(el)` 取句柄；
  `createTreeListElement()` 返回 `{ root, api: handle }`。
- **元素数据**：`elementDataOf` / `getListConfig` 仍以元素为 key；句柄只是门面。
- **状态视图**：元素上可以保留同名状态字段（`dataValue`、`elements` 等）供既有读取方使用，
  但**不得再挂方法**。

现状以脚本为准，本文不写会过期的数字：

```shell
node scripts/element-host-inventory.mjs [--json]     # 宿主类型 / 工厂 / YamiElement 站点分类
```

**迁移顺序固定**：attach 返回 api 对象 → 工厂返回 pair → 组件 / spec。
顺序反过来会出现「pair 的 api 其实是元素」，运行期方法全是 `undefined`，而编译期看不出来。

常见坑：

- ⚠️ **box 工厂与 var 工厂必须同一批迁**：`number-box` / `text-box` 的返回同时是
  `number-var` / `string-var` 的输入。
- ⚠️ **参数双变**：窗口补挂面用方法语法声明（`copy?(item?: unknown): void`），赋值端的域签名不用逐个改写；
  需要收窄宿主成员时用 `Omit<TreeListHost, ...>`，不要 `as unknown as` / `as never`。
- ⚠️ **vitest 断言坑**：`expect(句柄).toBe(元素)` 失败时，深打印 `__cssModules` Proxy 会抛
  `Cannot convert a Symbol value to a string`（栈里只有 CSS module 一帧）；正确断言是
  `expect(list?.element).toBe(handles.list)`。
- ⚠️ **改名当清零**：`element-api-attach` 只认 `attachApi(` / `attachElementApi(` 两个名字，
  改名后该轴恒读 0。判据要同时看 `element-host-inventory.mjs` 的工厂段，不能只看轴。
- ⚠️ **不为降轴写别名或双重断言**：`type X = YamiElement` 只是把站点搬家；`as unknown as`
  会把「这里其实要宿主方法」变成运行期 `undefined`。

## 6. 门禁与测试

### 6.1 提交前（钩子自动做）

`pre-commit` 会对暂存文件跑 `oxfmt --write` + `oxlint --fix`（串行，避免读到写了一半的文件）；
`commit-msg` 跑 commitlint。

### 6.2 按改动类型挑要跑的检查

| 你改了什么         | 本地至少跑                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| 任意代码           | `pnpm lint && pnpm format:check && pnpm typecheck`                          |
| 编辑器逻辑         | `pnpm -F @open-yami/editor test`                                                 |
| 组件库             | `pnpm -F @open-yami/ui-kit test && pnpm -F @open-yami/ui-kit run typecheck`           |
| 文案 / 语言包      | `pnpm i18n:guard`（改过 SFC 静态用法再加 `node scripts/i18n-skip-list.mjs`） |
| 样式               | `pnpm style:scope`                                                          |
| 依赖 / 构建配置    | `pnpm install --frozen-lockfile && pnpm deps:guard`                          |
| CI / workflow      | `pnpm workflows:check`                                                      |

### 6.3 门禁清单（会进 CI，别乱改口径）

| 命令                        | 作用                                                                 |
| --------------------------- | -------------------------------------------------------------------- |
| `window:guard`              | 窗口就绪契约（懒挂载窗口在 open 前必须就绪）                          |
| `inspector:root:guard`      | Inspector 根节点契约                                                 |
| `i18n:guard`                | 入口 + 全分片的 key 完整性、分片命名空间与 id 唯一性                  |
| `style:scope`               | 组件样式作用域                                                       |
| `text:check`                | 文本污染（控制字符、代码被吞进注释）                                 |
| `workflows:check`           | workflow 里引用的 `pnpm` 脚本与 `scripts/*.mjs` 必须存在              |
| `deps:guard`                | `electron` 版本三处一致、`vue`/`electron` 必须经 catalog 引用        |
| `e2e:fixture-check`         | 工程数据 schema 纪元在 4 处来源一致                                   |
| `lint` / `format:check`     | oxlint / oxfmt                                                       |
| `typecheck` / `typecheck:vue` | 编辑器 tsc（strict）与 vue-tsc 基线                                |
| `ui-kit build:types` / `typecheck` | 组件库声明与类型                                            |
| `export-electron typecheck` | 播放器壳主进程类型                                                   |
| `script pack`               | 资源包打包冒烟                                                       |

CI（`ci.yml`）分三段：**gates**（上面这些）→ **tests**（编辑器按 3 分片 + ui-kit）→ **build**
（`build:vite` + 模板单语言构建）。另有 `e2e.yml` 与每日 03:17 运行的 `coverage.yml`。

覆盖率台账是**只许降不许升**的棘轮，基线以 CI（Linux）采集为准；
确需调整时用 `pnpm coverage:baseline`，并把它当成一次有意识的放宽。

### 6.4 非门禁工具

| 命令                                   | 用途                                            |
| -------------------------------------- | ----------------------------------------------- |
| `node scripts/element-host-inventory.mjs` | 元素宿主现状盘点（人读报表，不是棘轮）          |
| `pnpm coverage` / `coverage:gate`      | 采集覆盖率并按目录比对基线                      |
| `pnpm e2e` / `e2e:fast`                | 真机 E2E                                        |
| `pnpm debug:template --lang=zh-CN`     | 组装模板 + 编译 + 启动播放器 dev                |

## 7. 发布

发布由 tag 触发，各条线互不影响：

| Tag                | 产物                                       |
| ------------------ | ------------------------------------------ |
| `vX.Y.Z`           | 编辑器安装包（win / mac / linux）          |
| `export-vX.Y.Z`    | 播放器壳资源包（zip + manifest）           |
| `template-vX.Y.Z`  | 游戏模板资源包                             |
| `script-vX.Y.Z`    | 脚本模板资源包                             |
| `ui-kit-vX.Y.Z`    | 组件库发布到 npm                           |

首次或较大改动后建议先用**预发布版本**打一个 tag 跑通流水线，再发正式版。

## 8. 已知待办

- 元素契约尚未完成：`page-manager` / `command-list` / `menu-list` 三个宿主组件仍把方法挂在元素上
  （工厂没有生产消费方调用）。改造需要动 layout 引擎数据模型，或把 attach 整体对象化，属独立计划项。
- 已完成 pair 或句柄化的有：`select-list` / `scroll-bar` / `radio-box` / `nav-bar` / `drag-hint` / `tree`。
