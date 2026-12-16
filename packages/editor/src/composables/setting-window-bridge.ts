/**
 * `setting` 窗口的交接：只暴露窗口侧需要接收的命令。
 *
 * 设置项由 Vue 按 schema 渲染，服务层不再在窗口帧里查找控件；窗口打开与保存由
 * 窗口组件自己绑定，服务层只需要把「切到哪个分区」交给已挂载的窗口。
 */
import { createFormBridge } from './form-bridge';

export interface SettingWindowApi {
	/** 切到指定设置分区（窗口已挂载时可用）。 */
	openSection?(id: string): void;
}

const bridge = createFormBridge<SettingWindowApi>('setting');

/** 组件挂载时登记。 */
export const provideSettingWindowBridge = (api: SettingWindowApi): void => bridge.provide(api);
/** 组件卸载时注销（只清理自己登记的那一份）。 */
export const resetSettingWindowBridge = (api: SettingWindowApi): void => bridge.reset(api);
/** 服务层读取；窗口未挂载时返回 null。 */
export const getSettingWindowBridge = (): SettingWindowApi | null => bridge.get();
