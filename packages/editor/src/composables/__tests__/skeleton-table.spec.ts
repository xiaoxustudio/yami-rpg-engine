import { describe, expect, it, vi } from 'vitest';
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

		expect(table.pickHandle('list')?.element()).toBe(newEl);

		table.set('list', newEl);
		expect(table.pickHandle('list')?.element()).toBe(newEl);
	});

	it('没有已挂载版本时退回表里的节点（引擎侧用 isConnected 判断就绪）', () => {
		const table = createSkeletonTable({ list: 'sk-list-b' });
		const detached = document.createElement('div');
		table.set('list', detached);
		expect(table.pickHandle('list')?.element()).toBe(detached);
		expect(table.pickHandle('list')?.element()?.isConnected).toBe(false);
	});

	it('注册控件时产出句柄，get/pick 仍返回根元素', () => {
		const table = createSkeletonTable({ list: 'sk-list-c' });
		const el = document.createElement('div');
		const write = vi.fn();
		const clear = vi.fn();
		const setVisible = vi.fn();
		const control = {
			root: el,
			read: () => 'v',
			write,
			clear,
			setRelatedVisible: setVisible
		};
		table.set('list', control);

		expect(table.get('list')).toBe(el);
		expect(table.pickHandle('list')?.element()).toBe(el);
		const handle = table.getHandle('list');
		expect(handle?.read()).toBe('v');
		handle?.write('next');
		expect(write).toHaveBeenCalledWith('next');
		handle?.setVisible(false);
		expect(setVisible).toHaveBeenCalledWith(false);
		handle?.clear();
		expect(clear).toHaveBeenCalled();
	});

	it('pickHandle 在未挂载时按 id 兜底产出元素句柄', () => {
		const table = createSkeletonTable({ list: 'sk-list-d' });
		const el = document.createElement('div');
		el.id = 'sk-list-d';
		document.body.appendChild(el);

		const handle = table.pickHandle('list');
		expect(handle?.element()).toBe(el);
		expect(handle?.isConnected()).toBe(true);
	});
});
