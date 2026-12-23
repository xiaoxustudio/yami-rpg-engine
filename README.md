# Yami rpg editor 社区分支

<hr>

Yami rpg editor 是一款以用户友好性著称的 2D RPG 编辑器

官方QQ群：`3992050`

##

![Yami_RPG_Editor](https://shared.cdn.queniuqe.com/store_item_assets/steam/apps/1964480/header.jpg?t=1742510557)

如果你觉得此软件不错的话，欢迎前往Steam**支持正版**：[Yami RPG Editor](https://store.steampowered.com/app/1964480/Yami_RPG_Editor/)

## 开始

```shell
pnpm install

pnpm dev # 调试 editor
```

构建产物

```shell
# windows
pnpm run build:win

# macos
pnpm run build:mac

pnpm run build:macArm

pnpm run build:universal

# linux
pnpm run build:linux

# exe
# 后面加exe 则是打包setup版本


# 构建游戏模板
pnpm -F @yami/template-arpg run build # 构建模板（默认中文）
pnpm -F @yami/template-arpg run build:zh-cn
pnpm -F @yami/template-arpg run build:en-us # 构建模板（英文）
pnpm -F @yami/template-arpg run build:all # 构建所有模板

# 导出模板
pnpm -F @yami/export-electron run build:template # 构建模板（win）
pnpm -F @yami/export-electron run build:template:mac # 构建模板（macos）

# 导出模板打包为 zip，zip 会内嵌 resource.json 版本元数据，供编辑器本地拖拽安装识别版本。
# win
pnpm -F @yami/export-electron run pack:templates # 构建产物打包为zip
pnpm -F @yami/export-electron run pack:templates -- --platform=win-x64 # 构建模板（win-x64）

# mac
pnpm -F @yami/export-electron run build:template:mac
pnpm -F @yami/export-electron run pack:templates -- --platform=mac-universal
```

## 调试游戏模板与导出模板

```shell
# 组装 template-arpg（中文）→ tsc 编译 Dist → 启动导出模板 dev（自动开 DevTools）
pnpm debug:template --lang=zh-CN

# 监听模式：修改 runtime/ 或 languages/<lang>/ 后自动重组装 + 重编译（导出 DevTools 手动刷新）
pnpm debug:template:watch --lang=en-US

# 仅快速组装（不打 zip，用于单独迭代模板内容）
pnpm -F @yami/template-arpg dev:assemble:zh-cn

# 主进程调试（V8 inspector）
pnpm debug:template --inspect
```

`--lang` 支持 `zh-CN` / `en-US`；`--player-only` 可跳过组装直接复用已有 `out/` 产物。

## 外部 Browser 插件

您可在目录下的`extension`文件夹中添加浏览器插件，软件会自行扫描并添加

## 扩展插件（Extension）

编辑器内置可插拔扩展宿主（`@yami/plugin-sdk` + `@yami/plugin-host`）：插件以独立前端工程创建，支持声明式贡献、懒激活、运行时停用/移除与开发态 HMR。编辑器侧提供「窗口 → 扩展」管理器与「窗口 → 命令面板」，插件可向「视图」「窗口」菜单注入命令项，并接收 `project:opened/saved/closed` 事件。

```shell
# 启动编辑器并挂载示例插件（改插件源码即热更新）；菜单「窗口 → 扩展」查看
node packages/plugin-cli/bin/ymext.mjs dev --dir examples/demo-plugin
```

示例工程见 [`examples/demo-plugin`](./examples/demo-plugin)；TypeScript CLI 源码位于 `packages/plugin-cli/src`，由 `tsdown` 构建到 `dist`，首次使用或修改后执行 `pnpm run build:cli`。交互式脚手架：

```shell
node packages/plugin-cli/bin/ymext.mjs create --id acme.hello --name "Acme Hello" --dir examples/acme-hello --yes
```

构建、校验、打包与仓库索引：

```shell
node packages/plugin-cli/bin/ymext.mjs build --dir examples/demo-plugin
node packages/plugin-cli/bin/ymext.mjs verify --dir examples/demo-plugin
node packages/plugin-cli/bin/ymext.mjs pack --dir examples/demo-plugin
node packages/plugin-cli/bin/ymext.mjs index --dir packages
```

打包产物（`.yami-plugin`，含完整性清单与可选 Ed25519 签名）可在编辑器「窗口 → 扩展 → 安装插件包…」中安装/更新，卸载会移除对应 profile 目录并清理偏好。插件作者指南与扩展点参考站点位于 [`site/plugin-docs/index.html`](./site/plugin-docs/index.html)，可用 `ymext docs` 重新生成；生产态经 `yami-plugin://` 协议与共享 import map 加载。

## 自行更新资源

1. 在 https://github.com/xiaoxustudio/yami-rpg-engine/releases 中将需要更新的资源包下载下来
2. 将其解压并替换到`C:\Users\<用户名>\.openyami\Templates`中
3. 将`C:\Users\<用户名>\.openyami\Templates\template.json`文件中的版本号改为所需版本
4. 重启编辑器即可

## 贡献者

![GitHub contributors](https://img.shields.io/github/contributors/xiaoxustudio/yami-rpg-engine)

<a href="https://github.com/xiaoxustudio/yami-rpg-engine/graphs/contributors">
  <img src="https://stg.contrib.rocks/image?repo=xiaoxustudio/yami-rpg-engine">
</a>

贡献请参照[CONTRIBUTING](./CONTRIBUTING.md)

## 关于

欢迎提出您宝贵的 **issue**，我们将会处理。

## 捐赠

社区版项目都是徐然一个人在维护，不管您捐赠一角还是一分，都是**徐然维护项目**的**动力**，加油，干就完了！！！

| 捐赠人   | QQ        | 金额 |
| :------- | --------- | ---: |
| 刀里个刀 | 420488038 |  200 |
| ya       | 332685057 |  100 |

<p align="center">
<img width="250" src="https://github.com/user-attachments/assets/4733d260-991a-4edb-aaa1-483dd3ef5d91" alt="1abcd7e53e8c72cf7b3b7770b48c001d_720">
</p>

## LICENSE

[you can see this](./LICENSE)
