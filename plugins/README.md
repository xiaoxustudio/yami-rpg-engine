# Template Plugins

`template-arpg` 的插件按独立仓库维护在本目录下，每个子目录是一个可单独初始化 git 仓库、单独 `ymext build/verify/pack` 的扩展工程。

- 插件 manifest：`package.json` 的 `yami.plugin`（`manifestVersion: 2`）
- 类型：`runtime`（模板运行时插件）、`command`（模板指令）、`script`（模板场景/界面脚本）
- 模板联动：`"template": "template-arpg"`
- 指令注册：`contributes['runtime.commands']`（或 `ctx.register('runtime.commands', ...)` / `ctx.commands.register`）
- 负载：`template/<lang>/...`，由 `template-arpg` 构建时按 `yami.plugins` 列表注入工程，并汇总为 `Data/runtime-plugins.json`
- 脚本不含 `@plugin` JSDoc 元数据；运行时脚本参数、指令与脚本定义来自扩展 manifest，模板运行时通过生成的 `Data/runtime-plugins.json` 加载
- 工程配置（插件启停、参数值、指令启停）保存在工程 `Data/plugins.json` / `Data/commands.json`，编辑器「扩展 → 运行时」页直接读写
- 开发态：编辑器 Vite 开发服务器会自动扫描本目录并挂载为扩展

旧版直接放在模板 `languages/<lang>/Assets/插件` 下的 JSDoc 插件不受支持。
