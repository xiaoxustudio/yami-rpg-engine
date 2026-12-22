# 扩展点参考

| 扩展点 | 名称 | 贡献类型 | 说明 | 编辑器消费 |
| --- | --- | --- | --- | --- |
| `commands` | 命令 | `CommandContribution` | 可执行命令：命令面板、扩展窗口与菜单共享；支持 keybindings 快捷键与懒激活。 | CommandPalette.vue、Extensions.vue、menu-bridge、keybinding-bridge |
| `views` | 视图 | `ViewContribution` | 插件提供的 Vue 视图组件；可嵌入扩展窗口或在布局引擎中停靠为工作区页签，停用插件时显示占位。 | Extensions.vue、PluginViewHost.vue、PluginViewsNav/Pages、layout |
| `menus` | 菜单 | `MenuContribution` | 向菜单栏 slot 注入菜单项，支持子菜单、分隔符、禁用项与命令目标。 | menu-bridge、title/menu-bar.ts |
| `statusBar` | 状态栏 | `StatusBarContribution` | 底部状态栏项：文本、图标（来自 icons 扩展点）、可点击执行命令。 | StatusBar.vue、status-bridge |
| `icons` | 图标 | `IconContribution` | 插件图标资源：glyph 字符或内联 SVG 标记，可在状态栏、视图与 UI 中按 id 引用。 | icon-bridge、PluginIcon.vue、StatusBar.vue |
| `inspector.fields` | 检查器字段 | `InspectorField` | 自定义字段渲染器，注册 type 后可由 settings 的 custom 字段按 fieldType 引用。 | Extensions.vue、 inspector-bridge、PluginFieldRenderer |
| `inspector.sections` | 检查器区块 | `InspectorSectionContribution` | 按 target（如 fileActor）向检查器面板注入插件区块组件；无 target 时全局显示。 | InspectorPanel.vue、InspectorSectionHost.vue、inspector-bridge |
| `settings` | 设置 | `SettingsContribution` | JSON Schema 风格的设置项：string/number/boolean/select/custom；按插件持久化并广播 settings:changed。 | Extensions.vue、PluginHost.getSettingValues/setSettingValue |
| `themes` | 主题 | `ThemeContribution` | 深色/浅色主题与 CSS 变量 token，可从视图菜单切换并持久化。 | theme-bridge、menubar |
| `data.types` | 数据类型 | `IdentifiedContribution` | 扩展数据模型类型的注册契约，供数据窗口与导入导出使用。 | 契约与注册表 |
| `file.editors` | 文件编辑器 | `IdentifiedContribution` | 为文件类型注册自定义编辑器。 | 契约与注册表 |
| `canvas.tools` | 画布工具 | `IdentifiedContribution` | 向场景画布注册工具按钮与交互。 | 契约与注册表 |
| `canvas.overlays` | 画布叠加层 | `IdentifiedContribution` | 向场景画布注册叠加渲染与交互层。 | 契约与注册表 |
| `importers` | 导入器 | `IdentifiedContribution` | 注册资源导入器。 | 契约与注册表 |
| `exporters` | 导出器 | `IdentifiedContribution` | 注册资源或工程导出器。 | 契约与注册表 |
| `validators` | 校验器 | `IdentifiedContribution` | 注册数据或资源校验规则。 | 契约与注册表 |
| `project.templates` | 工程模板 | `IdentifiedContribution` | 注册新工程模板。 | 契约与注册表 |
| `runtime.commands` | 运行时命令 | `RuntimeCommandSchema` | 可在编辑器内执行的运行时命令：扩展窗口运行时页与命令面板列出并调用 run，参数使用 RuntimeParameterSchema。 | runtime-bridge、RuntimePluginsPanel、CommandPalette |
| `runtime.plugins` | 运行时插件 | `RuntimePluginSchema` | 项目 JSDoc 运行时插件适配后的 schema：展示名称/版本/依赖/参数，并由适配器与参数渲染器消费。 | runtime-plugin-adapter、runtime-project-sync、RuntimePluginsPanel、部署导出 |
| `runtime.systems` | 运行时系统 | `RuntimeSystemSchema` | 运行时系统贡献，供运行时页与导出流程消费。 | runtime-bridge、RuntimePluginsPanel |
