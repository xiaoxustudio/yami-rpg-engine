import { describe, expect, it, vi } from 'vitest';
import { createTreeListHandle, treeListHandleOf } from '@open-yami/ui-kit';
import { setUiNode } from '@app/composables/ui-nodes';
import { getUIStore } from '@app/stores/ui';
import { rebindUiList } from '../ui-initialize';
import { UI } from '../ui-singleton';

/**
 * UI 页是懒挂载的（`PaletteNode` 用 `v-if`）：引擎初始化时列表可能还没挂，
 * `rebindUiList` 负责在页面挂载后把真实句柄接回引擎，并把数据源绑到 `store.nodes`。
 */
describe('rebindUiList：懒挂载后把真实句柄接回 UI 引擎', () => {
	it('绑定 store.nodes 并触发 update', () => {
		const el = document.createElement('div');
		document.body.appendChild(el);
		setUiNode('list', el);
		const handle = treeListHandleOf(el) ?? createTreeListHandle(el);
		const bind = vi.spyOn(handle, 'bind');
		const update = vi.spyOn(handle, 'update');
		getUIStore().nodes = [];

		rebindUiList.call(UI);

		expect(UI.list).toBe(handle);
		expect(bind).toHaveBeenCalled();
		expect(update).toHaveBeenCalled();
	});
});
