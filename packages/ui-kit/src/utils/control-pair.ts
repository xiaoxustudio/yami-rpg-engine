/**
 * 命令式控件工厂的返回形状：**元素只作 DOM，能力在 `api` 上**。
 *
 * `root` 只用于 append / 测量 / 事件挂载；方法一律从 `api` 取。
 */
export interface ControlPair<Api = object> {
	root: HTMLElement;
	api: Api;
}
