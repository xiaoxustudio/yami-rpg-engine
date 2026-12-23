# __PLUGIN_NAME__

Yami 编辑器扩展插件，由 `ymext create` 生成。

- 插件 id：`__PLUGIN_ID__`
- 版本：`0.1.0`

## 开发

```sh
__PM_INSTALL__
__PM_RUN__ dev
```

`dev` 会以开发模式启动编辑器并加载当前插件，修改源码后支持热更新。

## 构建、校验与打包

```sh
__PM_RUN__ build
__PM_RUN__ verify
__PM_RUN__ pack
```

打包产物为 `packages/__PLUGIN_ID__-0.1.0.yami-plugin`，可在编辑器「窗口 → 扩展 → 安装插件包…」中安装。
