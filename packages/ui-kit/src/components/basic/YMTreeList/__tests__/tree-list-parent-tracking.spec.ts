import { describe, expect, it } from 'vitest';
import { createTreeListHandle } from '@ui-kit/components/basic/YMTreeList/tree-api';
import { getListConfig } from '@ui-kit/utils/list-config';

type Item = {
	name: string;
	expanded?: boolean;
	children?: Item[];
	parent?: Item | null;
};

const makeList = (data: Item[]) => {
	const element = document.createElement('div');
	document.body.appendChild(element);
	const list = createTreeListHandle(element);
	list.bind(() => data as never);
	list.update();
	return { element, list };
};

describe('列表父链：新增 / 拖动 / 删除都按真实位置记账', () => {
	it('插入到父节点下时 parent 就是目标节点（不依赖渲染补写）', () => {
		const data: Item[] = [{ name: 'W', expanded: false, children: [] }];
		const { element, list } = makeList(data);
		const created: Item[] = [];
		getListConfig(element).onCreate = (item: unknown) => created.push(item as Item);
		const child: Item = { name: 'I', expanded: false, children: [] };
		list.addNodeTo(child as never, data[0] as never);
		expect(created).toEqual([child]);
		expect(child.parent).toBe(data[0]);
	});

	it('顶层插入时 parent 是树根（不是 null）', () => {
		const data: Item[] = [{ name: 'W', expanded: false, children: [] }];
		const { list } = makeList(data);
		const created: Item = { name: 'T', expanded: false, children: [] };
		list.addNodeTo(created as never, null);
		expect(created.parent).toBe(list.root);
	});

	it('拖动到折叠节点下后立即更新 parent（否则删除会从错误的兄弟表里摘）', () => {
		const data: Item[] = [
			{ name: 'W', expanded: false, children: [] },
			{ name: 'A', expanded: false, children: [] },
			{ name: 'B', expanded: false, children: [] }
		];
		const { list } = makeList(data);
		const moved = data[1];
		list.removeItemTo(moved as never, data[0] as never);
		expect(data[0].children!.map((item) => item.name)).toEqual(['A']);
		expect(moved.parent).toBe(data[0]);
	});

	it('parent 过期时删除仍按真实所在位置摘除，不误删兄弟', () => {
		const data: Item[] = [
			{ name: 'W', expanded: false, children: [] },
			{ name: 'B', expanded: false, children: [] }
		];
		const { element, list } = makeList(data);
		const deleted: Item[] = [];
		getListConfig(element).onDelete = (item: unknown) => deleted.push(item as Item);
		const moved: Item = { name: 'A', expanded: false, children: [] };
		(data[0].children as Item[]).push(moved);
		Object.defineProperty(moved, 'parent', {
			configurable: true,
			writable: true,
			value: list.root
		});
		list.deleteNode(moved as never);
		expect(data[0].children).toEqual([]);
		expect(data.map((item) => item.name)).toEqual(['W', 'B']);
		expect(deleted).toEqual([moved]);
	});
});
