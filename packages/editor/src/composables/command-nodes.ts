/**
 * 脚本指令面板的骨架节点表。
 *
 * `Command.vue` / `ScriptCommand.vue` 挂载时交出，模块读表（`pick` 带 id 兜底）。
 */
import { createSkeletonTable } from './skeleton-table';

export type ScriptCommandNodeKey = 'frame' | 'parameterPane' | 'parameterDetail' | 'parameterGrid';

export const scriptCommandNodes = createSkeletonTable<ScriptCommandNodeKey>({
	frame: 'scriptCommand',
	parameterPane: 'scriptCommand-parameter-pane',
	parameterDetail: 'scriptCommand-parameter-detail',
	parameterGrid: 'scriptCommand-parameter-grid'
});
