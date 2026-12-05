# Changelog

本项目的主要变更记录在此。发布条目的版本号必须与 `packages/editor/package.json` 一致。

## [Unreleased]

## [1.0.19-beta.1] - 2026-12-06

### Added

- 应用内自动更新：检查更新、下载进度、重启并安装（基于 electron-updater）
- 帮助菜单新增「检查更新」，更新状态与进度在独立窗口展示

### Changed

- 编辑器更新源改为当前仓库的 GitHub Releases
- 启动更新检查受「启动时检查更新」设置控制，不再弹出重新下载提示

### Fixed

- 开发模式/未打包环境正确显示更新不可用，而不是静默失败
- Linux 大小写敏感路径下的最近项目统计读取

