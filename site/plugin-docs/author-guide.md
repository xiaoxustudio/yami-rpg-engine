# Yami 编辑器扩展插件作者指南

## 快速开始

```shell
node packages/create-yami-plugin/bin/create-yami-plugin.mjs --id acme.hello --name "Acme Hello" --dir examples/acme-hello --yes
cd examples/acme-hello
node ../../packages/plugin-cli/bin/yami-plugin.mjs build
node ../../packages/plugin-cli/bin/yami-plugin.mjs dev
```

## Manifest（package.json 的 yami.plugin）

```json
{
  "manifestVersion": 1,
  "id": "acme.hello",
  "displayName": "Acme Hello",
  "version": "1.0.0",
  "engines": { "editor": "^1.0.0", "core": "^1.0.0", "pluginApi": "^1.0.0" },
  "permissions": ["project:read"],
  "activationEvents": ["onView:acme.hello.panel", "onCommand:acme.hello.greet"],
  "devEntry": "./src/index.ts",
  "entries": { "editor": "./dist/editor.js" },
  "contributes": {
    "commands": [{ "id": "acme.hello.greet", "title": "Acme: Greet", "keybindings": ["Mod+Alt+G"] }],
    "views": [{ "id": "acme.hello.panel", "title": "Hello", "location": "panel" }],
    "settings": []
  }
}
```

## 入口

```ts
import { definePlugin } from '@yami/plugin-sdk';

export default definePlugin({
  activate(ctx) {
    ctx.commands.register({ id: 'acme.hello.greet', run: () => 'hello' });
    ctx.views.register({ id: 'acme.hello.panel', component: () => import('./Panel.vue') });
  }
});
```

生命周期：`inactive → activating → active → deactivating → inactive`，失败进入 `failed`，不兼容进入 `incompatible`。
每次激活创建独立 `Scope`，注册、事件、i18n 与存储均随停用回收；声明式贡献在激活前即可被索引，运行时注册同 id 会合并覆盖。

## 扩展点

完整列表与当前编辑器和消费方见 `extension-points.md` / `extension-points.html`；共 20 个扩展点。

## 开发与 HMR

- 修改插件 SFC：Vue 组件 HMR，保留组件实例状态。
- 修改入口/依赖模块：插件级热重载（释放旧作用域后重新激活）。
- 修改 `package.json` 的 `yami.plugin`：dev server 监听 manifest 并推送 `yami:plugin-manifest`，宿主原地更新声明式贡献与入口，无需重启。
- 修改 `plugin-host` / `plugin-sdk` 源码：触发会话保留刷新（保存当前工程并在重载后恢复）。
- 扩展窗口视图区使用 KeepAlive 保留已打开视图实例状态。

## 构建、校验与分发

```shell
yami-plugin build   # 构建 dist/ 共享依赖外置
yami-plugin verify  # manifest、入口、裸模块、体积与宿主访问门禁
yami-plugin pack    # 生成 .yami-plugin（含 integrity.json，可用 --key 做 Ed25519 签名）
yami-plugin index   # 扫描包目录生成仓库索引 index.json
```

编辑器「窗口 → 扩展 → 安装插件包…」通过类型化 IPC 完成 zip 解压、manifest/engines/哈希/签名校验、原子替换与回滚；停用插件时停靠视图显示占位，移除会删除磁盘版本与偏好。

## 运行时插件

项目 JSDoc 插件会适配为 `RuntimePluginSchema`（`metaToRuntimePlugin`），参数映射为 `RuntimeParameterSchema` 并复用字段渲染器；扩展窗口「运行时」页与命令面板消费 `runtime.plugins`/`runtime.commands`/`runtime.systems`，部署导出会写入 `Data/runtime-plugins.json`。

## 安全

- 插件包必须通过 manifest/engines/integrity 校验，安装器静态拒绝 `__nodeRequire`、`require()`、`process`、`globalThis`、`eval`、`new Function` 与 `node:` 导入。
- 支持 Ed25519 签名包与受信任公钥（`trustedKeys` / `YAMI_PLUGIN_TRUSTED_KEYS`），可启用强制签名。
- 能力由 `permissions` 声明并经 `CapabilityGuard` 校验；插件平台源码不含 Node/Electron 直接访问，已通过类型化 IPC 网关访问插件发现与安装。
- `npm run e2e`/单测包含插件体积、激活/注册耗时、包大小与宿主访问基线门禁。
