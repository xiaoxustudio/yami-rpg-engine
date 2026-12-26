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
pnpm -F @open-yami/template-arpg run build # 构建模板（默认中文）
pnpm -F @open-yami/template-arpg run build:zh-cn
pnpm -F @open-yami/template-arpg run build:en-us # 构建模板（英文）
pnpm -F @open-yami/template-arpg run build:all # 构建所有模板

# 导出模板
pnpm -F @open-yami/export-electron run build:template # 构建模板（win）
pnpm -F @open-yami/export-electron run build:template:mac # 构建模板（macos）

# 导出模板打包为 zip，zip 会内嵌 resource.json 版本元数据，供编辑器本地拖拽安装识别版本。
# win
pnpm -F @open-yami/export-electron run pack:templates # 构建产物打包为zip
pnpm -F @open-yami/export-electron run pack:templates -- --platform=win-x64 # 构建模板（win-x64）

# mac
pnpm -F @open-yami/export-electron run build:template:mac
pnpm -F @open-yami/export-electron run pack:templates -- --platform=mac-universal
```

## 调试游戏模板与导出模板

```shell
# 直接启动导出模板开发（自动组装/编译 template-arpg，并开启热更）
pnpm -F @open-yami/export-electron dev
pnpm -F @open-yami/export-electron dev -- --lang=en-US

# 现有调试入口：委托 export-electron dev，自动组装/编译 template-arpg 并开启热更
# 支持 --lang=zh-CN|en-US、--inspect、--player-only（跳过重建）
pnpm debug:template --lang=zh-CN

# 监听模式为默认行为（保留 --watch 兼容参数）；模板变化自动重组装/重编译/刷新
pnpm debug:template:watch --lang=en-US

# 组装并编译模板（不打 zip，用于单独迭代模板内容）
pnpm -F @open-yami/template-arpg dev:assemble:zh-cn

# 主进程调试（V8 inspector）
pnpm debug:template --inspect
```

`--lang` 支持 `zh-CN` / `en-US`；`--player-only` 可跳过组装直接复用已有 `out/` 产物。

`packages/template-arpg` 采用标准 Vite 工程结构：运行时脚本源码位于 `src/`，静态模板文件位于 `public/`，根目录 `index.html` 为模板页面；运行时依赖 `axios`、`exceljs` 通过 pnpm 安装并由 Vite 打包进 ESM 模块 `dist/Dist/Script/runtime.js`，页面通过 `<script type="module">` 加载，不再携带 `Module/*.min.js` 手动脚本；同时生成模板工程所需的 `Script/runtime.d.ts`（引擎全局 API 与脚本接口声明）和 `Script/yami.ts` 变量枚举种子；模板工程不再携带引擎 `.ts` 源码、`yami` / `electron` / `node.js` 类型目录，`scripts/assemble-template.mjs` 再把构建产物与语言包、`plugins/` 负载组装为 `out/<resource>` 并打包。原 `yami.xxx.d.ts` 声明已合并进 `src/types.ts`，模板包自身的类型检查使用 `@types/node`；构建同时生成 `dist/index.d.ts`，其他包通过引入 `@open-yami/template-arpg` 或 `@open-yami/template-arpg/runtime` 即可获得原有类型。编辑器部署只复制打包后的单一运行时 `Dist/Script/runtime.js` 与 `yami.js`，不再复制 `Module` 或逐文件引擎脚本。

## 外部 Browser 插件

您可在目录下的`extension`文件夹中添加浏览器插件，软件会自行扫描并添加

## 扩展插件（Extension）

编辑器内置可插拔扩展宿主（`@open-yami/plugin-sdk` + `@open-yami/plugin-host`）：所有能力统一为「扩展」，manifest v2 通过 `kind` 区分多类型插件：

- `editor`：编辑器扩展（视图、命令、菜单、状态栏、检查器、设置、主题与运行时贡献）
- `runtime`：联动模板的运行时插件（例如 `template-arpg` 的全局插件）
- `command`：联动模板的指令插件（通过 `runtime.commands` 注册）
- `script`：联动模板的场景对象 / 界面元素脚本（通过 `runtime.scripts` 注册）

```shell
# 启动编辑器并挂载扩展（改插件源码即热更新）；菜单「窗口 → 扩展」查看
pnpm dev:plugin --dir examples/basic-plugin

# 仓库根 plugins/ 下的模板插件在开发态自动加载
```

示例工程见 [`examples/basic-plugin`](./examples/basic-plugin)（新增面板与命令的基础扩展）；TypeScript CLI 源码位于 `packages/plugin-cli/src`，由 `tsdown` 构建到 `dist`，首次使用或修改后执行 `pnpm run build:cli`。交互式脚手架：

```shell
pnpm ymext create --id acme.hello --name "Acme Hello" --dir examples/acme-hello --yes
pnpm ymext create --id template-arpg.damage-number --kind command --template-id template-arpg --dir plugins/damage-number --yes
```

构建、校验、打包与仓库索引：

```shell
pnpm ymext build --dir examples/basic-plugin
pnpm ymext verify --dir examples/basic-plugin
pnpm ymext pack --dir examples/basic-plugin
pnpm ymext index --dir packages
```

打包产物（`.ymext`，含完整性清单与可选 Ed25519 签名）可在编辑器「窗口 → 扩展 → 安装插件包…」中安装/更新，卸载会移除对应 profile 目录并清理偏好。插件作者指南与扩展点参考可用 `ymext docs` 生成；生产态经 `yami-plugin://` 协议与共享 import map 加载。

`@open-yami/plugin-sdk` 与 `@open-yami/plugin-cli` 通过 GitHub Actions（`.github/workflows/release-plugin.yml`）发布到 npm：推送 `plugin-vX.Y.Z` tag（两个包版本号保持一致）或手动触发该 workflow 并填写 tag。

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
