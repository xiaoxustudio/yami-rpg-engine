import { describe, expect, it, vi } from 'vitest';
import { elementDataOf } from '@open-yami/ui-kit';
import { bindUiListMembers, uiListMembers, updateListHead } from '../ui-list';
import { UI } from '../ui-singleton';
import type { UIListNodeShape } from '../ui-singleton';

/**
 * UI 列表的补挂方法挂在**句柄**上（元素只作 DOM），事件处理器里 `this` 是元素：
 * 两条都必须按句柄取能力，否则就是运行期 `xxx is not a function`（首次进项目实测过）。
 */
function makeHandle(extra: Record<string, unknown> = {}) {
	const element = document.createElement('div');
	document.body.appendChild(element);
	const handle = { element, ...extra } as never as UIListNodeShape;
	bindUiListMembers(handle);
	return { element, handle };
}

describe('UI 列表句柄：补挂方法按元素取数据、事件处理器按句柄取能力', () => {
	it('updateHead 读元素数据（不是句柄自身）', () => {
		const { element, handle } = makeHandle();
		const page = document.createElement('div');
		const head = document.createElement('div');
		elementDataOf<{ page: HTMLElement; head: HTMLElement }>(element).page = page;
		elementDataOf<{ page: HTMLElement; head: HTMLElement }>(element).head = head;
		// page.clientWidth 在 jsdom 里是 0：只验证取数据这一步不抛（用 `this` 会拿到 undefined）
		expect(() => handle.updateHead()).not.toThrow();
	});

	it('uiListMembers.updateHead 转发到列表句柄（窗口 resize / 打开文件后定位搜索框）', () => {
		const { element, handle } = makeHandle();
		const page = document.createElement('div');
		const head = document.createElement('div');
		elementDataOf<{ page: HTMLElement; head: HTMLElement }>(element).page = page;
		elementDataOf<{ page: HTMLElement; head: HTMLElement }>(element).head = head;
		const spy = vi.spyOn(handle, 'updateHead');
		UI.list = handle;
		updateListHead();
		expect(spy).toHaveBeenCalled();
	});

	it('listKeydown 从 UI.list 句柄取能力（DOM 监听只传 event）', () => {
		const duplicate = vi.fn();
		const { handle } = makeHandle({ data: [], read: () => ({ id: 1 }), duplicate });
		UI.list = handle;
		const event = new KeyboardEvent('keydown', { code: 'KeyD', ctrlKey: true });
		uiListMembers.listKeydown(event);
		expect(duplicate).toHaveBeenCalledWith({ id: 1 });
	});
});
