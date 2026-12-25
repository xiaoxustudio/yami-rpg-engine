# Template Plugins

`template-arpg` 的插件作为根仓库 pnpm workspace 的 monorepo 成员维护在本目录下，统一参与根仓库的依赖安装、类型检查与构建脚本：

```shell
pnpm install
pnpm plugins:typecheck
pnpm plugins:build
pnpm plugins:verify
```

每个子目录仍可单独 `ymext build/verify/pack` 或 `pnpm -F <package> run build`。

- 工程格式：与 `ymext create --template minimal` 一致，`src/index.ts` 使用 `definePlugin`，在 `activate(ctx)` 里通过 `ctx.register('runtime.plugins' | 'runtime.commands' | 'runtime.commandGroups' | 'runtime.scripts', ...)` 注册扩展贡献
- 插件 manifest：`package.json` 的 `yami.plugin`（`manifestVersion: 2`），声明 `devEntry: "./src/index.ts"` 与 `entries: { editor: "./dist/editor.js" }`
- 插件目录：
  - `src/`：编辑器扩展入口 `index.ts`、内置 i18n 文案 `i18n.ts`
  - `runtime/`：模板运行时脚本源码，写法同样是 `definePlugin({ name, activate(ctx) { ctx.register('script', { ... }) } })`
  - 插件 `tsconfig.json` 同时包含 `runtime/**/*.ts` 与模板构建生成的 `packages/template-arpg/dist/Script/runtime.d.ts`，编辑器与 `pnpm plugins:typecheck` 均会校验运行时脚本的全局引擎类型
  - `assets/`：模板工程资源文件（图片 / 动画 / 界面 / 事件等）
- 构建输出：`ymext build` 生成 `dist/editor.js` 与 `dist/template/Assets/Extensions/<plugin>/<file>`；运行时脚本源文件与 manifest 的 `script` 路径不带 GUID（如 `runtime/ActorTextDisplay.ts`），构建/打包时按贡献的 `id` 注入 GUID 生成目标文件（`ActorTextDisplay.<id>.ts`），资源按同目录输出
- 类型：`runtime`（模板运行时插件）、`command`（模板指令）、`script`（模板场景/界面脚本）
- 模板联动：`"template": "template-arpg"`
- 指令注册：`contributes['runtime.commands']` / `ctx.register('runtime.commands', ...)`
- 指令组：可用 `contributes['runtime.commandGroups']` / `ctx.register('runtime.commandGroups', { id, title, commands: [...] })` 注册多组指令，组内 `commands` 会自动展开为运行时指令并带上 `groupId`；也可以继续单独注册 `runtime.commands` 再用 `groupId` 归组。编辑器运行时页按组显示并支持组级开关，命令面板按组名分类，模板组装与部署导出会同步写入 `Data/runtime-plugins.json` 的 `commandGroups` 与指令 `groupId`
- i18n：消息通过扩展内置 `ctx.i18n.addMessages(locale, entries)` 手动注册，键名不再带 GUID；贡献在 manifest 中用 `i18nKey` 声明命名空间（自动对应 `.title`、`.description`、`.parameters.<key>.title`、`.parameters.<key>.description`、`.options.<index>`），也可在贡献/参数上用 `titleKey`、`descriptionKey` 或选项上的 `labelKey` 显式指定键名；`src/index.ts` 在 `ctx.register` 前用 `ctx.i18n.t` 取词并以 manifest 字符串作为 fallback
- 模板负载：单一语言无关，模板构建时按 manifest 贡献路径从 `runtime/` / `assets/` 注入工程并汇总为 `Data/runtime-plugins.json`；模板语言包仅保留确实需要本地化的项目资源覆盖
- 运行时脚本写法：不再使用 `export default class X implements Script<T>` 旧类写法，统一为 `definePlugin({ name, activate(ctx) { ctx.register('script', { ...方法/字段, setup(owner) {} }) } })`；模板运行时 `Data.loadScripts` 会拒绝未使用 `definePlugin` 的旧脚本
- 工程配置（插件启停、参数值、指令启停）保存在工程 `Data/plugins.json` / `Data/commands.json`，编辑器「扩展 → 运行时」页直接读写
- 开发态：编辑器 Vite 开发服务器会自动扫描本目录并挂载为扩展；单个插件可用 `node packages/plugin-cli/bin/ymext.mjs dev --dir plugins/<name>` 调试

旧版直接放在模板 `languages/<lang>/Assets/插件` 下的 JSDoc 插件不受支持。
