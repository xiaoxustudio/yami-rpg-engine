# Yami 示例扩展插件（Demo: Hello Yami）

一个**独立前端工程**形态的编辑器扩展：通过 `package.json` 的 `yami.plugin` 声明 manifest，入口 `src/index.ts` 使用 `definePlugin` 注册视图、命令、检查器字段与设置，视图是标准 Vue SFC。

## 在仓库内调试（HMR）

```shell
# 在仓库根目录：启动编辑器开发服务并把本目录挂进 Vite（改源码即热更新）
node packages/plugin-cli/bin/ymext.mjs dev --dir examples/demo-plugin

# 或手动指定插件目录后启动编辑器
YAMI_PLUGIN_DIRS=examples/demo-plugin pnpm dev
```

打开编辑器菜单「窗口 → 扩展」，在左侧选中 **Demo: Hello Yami**：

- 「视图」页 → 打开 **Hello Panel**（首次打开时按激活事件 `onView:demo.hello.panel` 懒激活插件）；
- 「命令」页 → 运行 **Demo: Say Hello**；
- 「设置」页 → 修改 Greeting / Repeat / Shout / Style，再运行命令或刷新面板；
- 修改 `src/HelloPanel.vue` 的模板/样式：Vue 组件 HMR，不丢编辑器会话；
- 修改 `src/index.ts` 或 `src/state.ts`：插件级热重载（释放旧作用域 → 重新激活 → 视图重新挂载）。

## 构建与校验

```shell
node packages/plugin-cli/bin/ymext.mjs build --dir examples/demo-plugin
node packages/plugin-cli/bin/ymext.mjs verify --dir examples/demo-plugin
```

构建产物在 `dist/`：`editor.js`（ESM）、`editor.css`、`manifest.json`。共享依赖（`vue`、`pinia`、`@yami/plugin-sdk`、`@yami/ui-kit` 等）不打进产物，由编辑器构建期注入的 import map 提供单实例。

## 独立工程用法

在仓库外创建插件时，按同样布局建立工程并安装依赖：

```shell
pnpm add vue pinia
pnpm add -D vite @vitejs/plugin-vue @yami/plugin-sdk @yami/plugin-cli
```

`vite.config.ts` 使用内置预设：

```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { yamiPlugin } from '@yami/plugin-cli';

export default defineConfig({
	plugins: [vue(), yamiPlugin()]
});
```

`yamiPlugin()` 会从 `ymext.config.{ts,mts,cts,js,mjs,cjs,json}` 或 `package.json` 的 `yami.plugin` 读取入口（`devEntry`，默认 `src/index.ts`）与共享依赖清单，完成库模式构建、共享依赖外置到 `@yami-shared/*` 并生成 `dist/manifest.json`。
