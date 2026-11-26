import { describe, expect, it } from 'vitest';
import { createSkeletonTable } from '../skeleton-table';

/**
 * 懒挂载的页面会「先 unmount 再 mount」：期间骨架表里还留着 detached 的旧元素。
 * `pick` 必须跳过它，否则引擎会拿到宽高为 0 的旧节点（列表/画面空白）。
 */
describe('createSkeletonTable.pick', () => {
	it('跳过 detached 的旧节点，按 id 取新挂载的节点', () => {
		const table = createSkeletonTable({ list: 'sk-list-a' });
		const oldEl = document.createElement('div');
		table.set('list', oldEl);
		const newEl = document.createElement('div');
		newEl.id = 'sk-list-a';
		document.body.appendChild(newEl);

		expect(table.pick('list')).toBe(newEl);

		table.set('list', newEl);
		expect(table.pick('list')).toBe(newEl);
	});

	it('没有已挂载版本时退回表里的节点（引擎侧用 isConnected 判断就绪）', () => {
		const table = createSkeletonTable({ list: 'sk-list-b' });
		const detached = document.createElement('div');
		table.set('list', detached);
		expect(table.pick('list')).toBe(detached);
		expect(table.pick('list')?.isConnected).toBe(false);
	});
});
