# Yami 基础扩展插件示例

一个独立前端工程形态的编辑器扩展，演示两件最基础的事：

- 新增一个面板（`views` 贡献 + `ctx.views.register` 注册 Vue 组件）
- 新增一条命令（`commands` 贡献 + `ctx.commands.register` 注册执行逻辑）

- 插件 id：`example.basic`
- 面板：`example.basic.panel`
- 命令：`example.basic.hello`

## 开发

```shell
# 在仓库根目录安装依赖后，直接使用插件脚本（ymext 来自 @open-yami/plugin-cli）
pnpm -F yami-plugin-basic dev
pnpm -F yami-plugin-basic build
pnpm -F yami-plugin-basic verify
pnpm -F yami-plugin-basic pack
pnpm -F yami-plugin-basic typecheck

# 或在仓库根目录直接通过快捷脚本启动
pnpm dev:plugin --dir examples/basic-plugin
```

本示例是 pnpm workspace 成员，`@open-yami/plugin-cli` 与 `@open-yami/plugin-sdk` 通过工作区链接安装，脚本里的 `ymext` 来自该依赖的 bin。复制到仓库外使用时，把这两个依赖改成已发布版本（如 `^1.0.0`）并执行 `pnpm install` 即可。

打开编辑器「窗口 → 扩展」，选中 **Example: Basic Extension**：

- 「视图」页 → 打开 **Basic Panel**
- 「命令」页 / 命令面板 → 运行 **Example: Say Hello**
- 修改 `src/` 下源码即热更新

## 构建、校验与打包

```shell
pnpm -F yami-plugin-basic build
pnpm -F yami-plugin-basic verify
pnpm -F yami-plugin-basic pack
```

## 文件结构

- `ymext.config.ts`：manifest，声明 `contributes.commands` 与 `contributes.views`
- `src/index.ts`：插件入口，`definePlugin` 中注册面板组件与命令处理
- `src/BasicPanel.vue`：面板视图，按钮触发 `example.basic.hello`
- `src/state.ts`：面板与插件入口共享的响应式状态

manifest 负责声明贡献（菜单/面板/命令在未激活时也可见），`activate(ctx)` 里再注册具体实现；两者 id 需保持一致。
