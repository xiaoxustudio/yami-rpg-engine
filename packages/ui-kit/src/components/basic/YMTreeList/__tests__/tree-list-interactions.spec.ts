import { describe, expect, it, vi } from 'vitest';
import { treeListHandleOf } from '@ui-kit/components/basic/YMTreeList/tree-api';

/** 元素只作 DOM；列表方法在句柄上。 */
const api = (el: HTMLElement) => treeListHandleOf(el)!;
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import YMTreeList from '@ui-kit/components/basic/YMTreeList/YMTreeList.vue';
import { treeRowCount, treeRowElement } from '@ui-kit/components/basic/YMTreeList/tree-api';
import { elementDataOf } from '@ui-kit/utils/element-data';
import { getListConfig } from '@ui-kit/utils/list-config';
import { readPayload } from '@ui-kit/utils/payload-event';
import type { DragAndDropHintApi } from '@ui-kit/components/business/YMDragAndDropHint/drag-and-drop-hint-api';

const mockHeight = (el: HTMLElement): void => {
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true });
};

interface TreeData {
	id: string;
	name: string;
	class: string;
	expanded?: boolean;
	parent?: TreeData | null;
	element?: HTMLElement;
	children?: TreeData[];
}

interface TreeListElement extends HTMLElement {
	[k: string]: unknown;
	bind: (fn: () => TreeData[]) => void;
	update: () => void;
	read: () => TreeData | null;
	select: (item: TreeData) => void;
	unselect: (item?: TreeData) => void;
	unselectIn: (item: TreeData) => void;
	duplicate: (item: TreeData) => void;
	expandSelection: () => void;
	on: (name: string, cb: (e: Event & { value: unknown }) => void) => void;
	removable: boolean;
	lockDirectory: boolean;
	display: string;
	root: TreeData | null;
}

interface TreeListElementData {
	dragging:
		| null
		| (MouseEvent & {
				target: HTMLElement;
				hint: { root: HTMLElement; api: DragAndDropHintApi };
		  });
}
const listData = (el: unknown): TreeListElementData => elementDataOf<TreeListElementData>(el);

const draggingHint = (el: unknown): { root: HTMLElement; api: DragAndDropHintApi } =>
	listData(el).dragging!.hint;

const makeData = (): TreeData[] => [
	{
		id: 'folder1',
		name: 'Folder',
		class: 'folder',
		expanded: true,
		children: [
			{ id: 'child1', name: 'Child 1', class: 'file' },
			{ id: 'child2', name: 'Child 2', class: 'file' }
		]
	},
	{ id: 'item1', name: 'Item 1', class: 'file' }
];

const makeDataTransfer = (): DataTransfer => {
	return {
		dropEffect: 'none',
		effectAllowed: 'all',
		setDragImage: () => {}
	} as unknown as DataTransfer;
};

const fireMouse = (target: HTMLElement, type: string, init: Record<string, unknown>): void => {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true });
	for (const key of Object.keys(init)) {
		Object.defineProperty(event, key, { value: init[key], configurable: true });
	}
	target.dispatchEvent(event);
};

const fireKey = (target: HTMLElement, init: Record<string, unknown>): void => {
	const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
	for (const key of Object.keys(init)) {
		Object.defineProperty(event, key, { value: init[key], configurable: true });
	}
	target.dispatchEvent(event);
};

const mountList = async (): Promise<{
	wrapper: ReturnType<typeof mount>;
	el: TreeListElement;
	data: TreeData[];
}> => {
	const wrapper = mount(YMTreeList, { attachTo: document.body });
	const el = wrapper.element as unknown as TreeListElement;
	mockHeight(el);
	const data = makeData();
	api(el).bind(() => data);
	await nextTick();
	api(el).update();
	await nextTick();
	return { wrapper, el, data };
};

describe('YMTreeList 拖拽交互', () => {
	it('dragstart 建立 dragging、hint 与 dragging class', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		expect(listData(el).dragging).not.toBe(null);
		const hint = draggingHint(el);
		expect(hint.root.classList.contains('drag-and-drop-hint')).toBe(true);
		expect(hint.root.classList.contains('for-list')).toBe(true);
		expect(hint.root.classList.contains('hidden')).toBe(true);
		expect(hint.root.parentNode).toBe(el.parentNode);
		expect(el.classList.contains('dragging')).toBe(true);
		expect(Object.getOwnPropertyDescriptor(listData(el).dragging!, 'offsetY')).toMatchObject({
			writable: true
		});
		wrapper.unmount();
	});

	it('dragstart 调用列表配置的 onDragStart', async () => {
		const { wrapper, el, data } = await mountList();
		const onDragStart = vi.fn();
		getListConfig(el).removable = true;
		getListConfig(el).onDragStart = onDragStart;
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		expect(onDragStart).toHaveBeenCalledTimes(1);
		expect(onDragStart.mock.calls[0][1]).toBe(data[1]);
		wrapper.unmount();
	});

	it('dragstart 尊重 lockDirectory：folder 被拦截、file 放行', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		getListConfig(el).lockDirectory = true;
		api(el).select(data[0]);
		await nextTick();
		fireMouse(treeRowElement(data[0]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		expect(listData(el).dragging).toBe(null);
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		expect(listData(el).dragging).not.toBe(null);
		wrapper.unmount();
	});

	it('search 模式拒绝 dragstart', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		const row = treeRowElement(data[0]) as HTMLElement;
		api(el).display = 'search';
		api(el).select(data[0]);
		await nextTick();
		fireMouse(row, 'dragstart', { dataTransfer: makeDataTransfer() });
		expect(listData(el).dragging).toBe(null);
		wrapper.unmount();
	});

	it('dragover 按 offsetY 计算 before/into/after 并命中 node-item', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		const folder = treeRowElement(data[0]) as HTMLElement;
		fireMouse(folder, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 2 });
		expect(draggingHint(el).api.position).toBe('before');
		expect(draggingHint(el).api.target).toBe(folder);
		fireMouse(folder, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 8 });
		expect(draggingHint(el).api.position).toBe('into');
		await nextTick();
		expect(folder.classList.contains('hint')).toBe(true);
		fireMouse(folder, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 20 });
		expect(draggingHint(el).api.position).toBe('after');
		fireMouse(el, 'dragend', {});
		wrapper.unmount();
	});

	it('dragover 无子节点目标按 10px 阈值切分 before/after', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		const child = treeRowElement(data[0].children![0]) as HTMLElement;
		fireMouse(child, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 5 });
		expect(draggingHint(el).api.position).toBe('before');
		fireMouse(child, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 12 });
		expect(draggingHint(el).api.position).toBe('after');
		fireMouse(el, 'dragend', {});
		wrapper.unmount();
	});

	it('dragover 空白区域产生 append 指示器', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		fireMouse(el, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 100 });
		const hint = draggingHint(el);
		expect(hint.api.position).toBe('append');
		expect(hint.api.target).toBe(treeRowElement(data[1]) as HTMLElement);
		fireMouse(el, 'dragend', {});
		wrapper.unmount();
	});

	it('drop into folder 追加子节点并派发 remove record', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		const source = data[1];
		const records: { value: unknown }[] = [];
		api(el).on('record', (e: Event & { value: unknown }) => records.push({ value: e.value }));
		api(el).select(source);
		await nextTick();
		fireMouse(treeRowElement(source) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		fireMouse(treeRowElement(data[0]) as HTMLElement, 'dragover', {
			dataTransfer: makeDataTransfer(),
			offsetY: 8
		});
		fireMouse(el, 'drop', { dataTransfer: makeDataTransfer() });
		expect(data[0].children!.map((c: TreeData) => c.id)).toEqual(['child1', 'child2', 'item1']);
		expect(records).toEqual([
			{
				value: {
					type: 'remove',
					item: source,
					source: { parent: api(el).root, index: 1 },
					destination: { parent: data[0], index: 2 }
				}
			}
		]);
		expect(el.classList.contains('dragging')).toBe(false);
		expect(listData(el).dragging).toBe(null);
		wrapper.unmount();
	});

	it('drop before 插入到目标节点前', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		fireMouse(treeRowElement(data[0].children![0]) as HTMLElement, 'dragover', {
			dataTransfer: makeDataTransfer(),
			offsetY: 3
		});
		fireMouse(el, 'drop', { dataTransfer: makeDataTransfer() });
		expect(data[0].children!.map((c: TreeData) => c.id)).toEqual(['item1', 'child1', 'child2']);
		expect(data.map((i: TreeData) => i.id)).toEqual(['folder1']);
		wrapper.unmount();
	});

	it('drop after 将 folder 内节点移出到 root 末尾', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[0].children![1]);
		await nextTick();
		fireMouse(treeRowElement(data[0].children![1]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'dragover', {
			dataTransfer: makeDataTransfer(),
			offsetY: 15
		});
		fireMouse(el, 'drop', { dataTransfer: makeDataTransfer() });
		expect(data[0].children!.map((c: TreeData) => c.id)).toEqual(['child1']);
		expect(data.map((i: TreeData) => i.id)).toEqual(['folder1', 'item1', 'child2']);
		wrapper.unmount();
	});

	it('drop 空白区域 append 到 root 末尾', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[0].children![0]);
		await nextTick();
		fireMouse(treeRowElement(data[0].children![0]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		fireMouse(el, 'dragover', { dataTransfer: makeDataTransfer(), offsetY: 100 });
		fireMouse(el, 'drop', { dataTransfer: makeDataTransfer() });
		expect(data[0].children!.map((c: TreeData) => c.id)).toEqual(['child2']);
		expect(data.map((i: TreeData) => i.id)).toEqual(['folder1', 'item1', 'child1']);
		wrapper.unmount();
	});

	it('禁止 folder 拖入自身子孙：hint 隐藏、drop 为空操作', async () => {
		const { wrapper, el, data } = await mountList();
		getListConfig(el).removable = true;
		api(el).select(data[0]);
		await nextTick();
		fireMouse(treeRowElement(data[0]) as HTMLElement, 'dragstart', {
			dataTransfer: makeDataTransfer()
		});
		fireMouse(treeRowElement(data[0].children![0]) as HTMLElement, 'dragover', {
			dataTransfer: makeDataTransfer(),
			offsetY: 3
		});
		expect(draggingHint(el).root.classList.contains('hidden')).toBe(true);
		fireMouse(el, 'drop', { dataTransfer: makeDataTransfer() });
		expect(data[0].children!.map((c: TreeData) => c.id)).toEqual(['child1', 'child2']);
		expect(data.map((i: TreeData) => i.id)).toEqual(['folder1', 'item1']);
		expect(listData(el).dragging).toBe(null);
		wrapper.unmount();
	});
});

describe('YMTreeList 键盘导航', () => {
	it('ArrowDown/ArrowUp 移动选择且在边界不越界', async () => {
		const { wrapper, el, data } = await mountList();
		fireKey(el, { code: 'ArrowDown' });
		expect(api(el).read()).toBe(data[0]);
		fireKey(el, { code: 'ArrowDown' });
		expect(api(el).read()).toBe(data[0].children![0]);
		fireKey(el, { code: 'ArrowUp' });
		expect(api(el).read()).toBe(data[0]);
		fireKey(el, { code: 'ArrowUp' });
		fireKey(el, { code: 'ArrowUp' });
		fireKey(el, { code: 'ArrowUp' });
		expect(api(el).read()).toBe(data[0]);
		fireKey(el, { code: 'ArrowDown' });
		fireKey(el, { code: 'ArrowDown' });
		fireKey(el, { code: 'ArrowDown' });
		fireKey(el, { code: 'ArrowDown' });
		fireKey(el, { code: 'ArrowDown' });
		expect(api(el).read()).toBe(data[1]);
		wrapper.unmount();
	});

	it('ArrowDown 无选中从首节点开始、ArrowUp 无选中落到末节点', async () => {
		const { wrapper, el, data } = await mountList();
		fireKey(el, { code: 'ArrowUp' });
		expect(api(el).read()).toBe(data[1]);
		api(el).unselect();
		await nextTick();
		fireKey(el, { code: 'ArrowDown' });
		expect(api(el).read()).toBe(data[0]);
		wrapper.unmount();
	});

	it('Enter 对选中节点派发 open 事件', async () => {
		const { wrapper, el, data } = await mountList();
		let opened: unknown = null;
		api(el).on('open', (e: Event & { value: unknown }) => (opened = e.value));
		api(el).select(data[1]);
		await nextTick();
		fireKey(el, { code: 'Enter' });
		expect(opened).toBe(data[1]);
		wrapper.unmount();
	});

	it('ArrowRight 展开选中 folder', async () => {
		const { wrapper, el, data } = await mountList();
		api(el).select(data[0]);
		await nextTick();
		data[0].expanded = false;
		api(el).update();
		await nextTick();
		expect(treeRowCount(el)).toBe(2);
		fireKey(el, { code: 'ArrowRight' });
		expect(data[0].expanded).toBe(true);
		expect(treeRowCount(el)).toBe(4);
		wrapper.unmount();
	});

	it('无关按键与 altKey 不改变选择', async () => {
		const { wrapper, el, data } = await mountList();
		api(el).select(data[1]);
		await nextTick();
		fireKey(el, { code: 'KeyA' });
		expect(api(el).read()).toBe(data[1]);
		fireKey(el, { code: 'ArrowUp', altKey: true });
		fireKey(el, { code: 'ArrowDown', altKey: true });
		expect(api(el).read()).toBe(data[1]);
		wrapper.unmount();
	});
});

describe('YMTreeList 右键 popup', () => {
	it('右键选中节点派发 popup，value 为节点并携带坐标', async () => {
		const { wrapper, el, data } = await mountList();
		el.focus();
		let popup: (Event & { value: unknown; clientX: number; clientY: number }) | null = null;
		api(el).on('popup', (e) => {
			popup = readPayload<{ value: unknown; clientX: number; clientY: number }>(e);
		});
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'pointerdown', {
			button: 2,
			clientX: 100,
			clientY: 40
		});
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'pointerup', {
			button: 2,
			clientX: 100,
			clientY: 40
		});
		expect(popup!.value).toBe(data[1]);
		expect(popup!.clientX).toBe(100);
		expect(popup!.clientY).toBe(40);
		wrapper.unmount();
	});

	it('右键空白区域派发 popup，value 为 null', async () => {
		const { wrapper, el } = await mountList();
		el.focus();
		let popup: (Event & { value: unknown }) | null = null;
		api(el).on('popup', (e) => (popup = readPayload<{ value: unknown }>(e)));
		fireMouse(el, 'pointerup', { button: 2, clientX: 10, clientY: 300 });
		expect(popup!.value).toBe(null);
		wrapper.unmount();
	});

	it('右键未选中节点先选中再派发 popup', async () => {
		const { wrapper, el, data } = await mountList();
		el.focus();
		let popup: (Event & { value: unknown }) | null = null;
		api(el).on('popup', (e) => (popup = readPayload<{ value: unknown }>(e)));
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'pointerdown', {
			button: 2,
			clientX: 100,
			clientY: 40
		});
		expect(api(el).read()).toBe(data[1]);
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'pointerup', {
			button: 2,
			clientX: 100,
			clientY: 40
		});
		expect(popup!.value).toBe(data[1]);
		wrapper.unmount();
	});

	it('列表未聚焦时不派发 popup', async () => {
		const { wrapper, el, data } = await mountList();
		let popup: (Event & { value: unknown }) | null = null;
		api(el).on('popup', (e) => (popup = readPayload<{ value: unknown }>(e)));
		api(el).select(data[1]);
		await nextTick();
		fireMouse(treeRowElement(data[1]) as HTMLElement, 'pointerup', {
			button: 2,
			clientX: 100,
			clientY: 40
		});
		expect(popup).toBe(null);
		wrapper.unmount();
	});
});

describe('YMTreeList unselectIn 与空白点击', () => {
	it('unselectIn 取消子树内选中项', async () => {
		const { wrapper, el, data } = await mountList();
		api(el).select(data[0].children![1]);
		await nextTick();
		api(el).unselectIn(data[0]);
		await nextTick();
		expect(api(el).read()).toBe(null);
		wrapper.unmount();
	});

	it('unselectIn 不影响子树外选中项', async () => {
		const { wrapper, el, data } = await mountList();
		api(el).select(data[1]);
		await nextTick();
		api(el).unselectIn(data[0]);
		await nextTick();
		expect(api(el).read()).toBe(data[1]);
		wrapper.unmount();
	});

	it('unselectIn 派发 unselect 事件且 value 为被移除项', async () => {
		const { wrapper, el, data } = await mountList();
		const removed: unknown[] = [];
		api(el).on('unselect', (e: Event & { value: unknown }) => removed.push(e.value));
		api(el).select(data[0].children![1]);
		await nextTick();
		api(el).unselectIn(data[0]);
		await nextTick();
		expect(removed).toEqual([[data[0].children![1]]]);
		wrapper.unmount();
	});

	it('点击空白区域不清除当前选择', async () => {
		const { wrapper, el, data } = await mountList();
		api(el).select(data[1]);
		await nextTick();
		fireMouse(el, 'pointerdown', { button: 0, clientX: 5, clientY: 300 });
		fireMouse(el, 'pointerup', { button: 0, clientX: 5, clientY: 300 });
		expect(api(el).read()).toBe(data[1]);
		wrapper.unmount();
	});
});

describe('YMTreeList 行点击选中', () => {
	const labelOf = (row: HTMLElement): HTMLElement =>
		row.querySelector('.node-text') as HTMLElement;

	it('点击带子节点行的文本可选中该行', async () => {
		const { wrapper, el, data } = await mountList();
		fireMouse(labelOf(treeRowElement(data[0]) as HTMLElement), 'pointerdown', {
			button: 0,
			clientX: 60
		});
		await nextTick();
		expect(api(el).read()).toBe(data[0]);
		wrapper.unmount();
	});

	it('点击无子节点行的文本可选中该行', async () => {
		const { wrapper, el, data } = await mountList();
		fireMouse(labelOf(treeRowElement(data[1]) as HTMLElement), 'pointerdown', {
			button: 0,
			clientX: 60
		});
		await nextTick();
		expect(api(el).read()).toBe(data[1]);
		wrapper.unmount();
	});

	it('点击折叠标记只切换展开，不改变选中', async () => {
		const { wrapper, el, data } = await mountList();
		const row = treeRowElement(data[0]) as HTMLElement;
		fireMouse(row.querySelector('.folder-mark') as HTMLElement, 'pointerdown', {
			button: 0,
			clientX: 8
		});
		await nextTick();
		expect(data[0].expanded).toBe(false);
		expect(api(el).read()).toBe(null);
		wrapper.unmount();
	});

	it('点击行内图标与行空白区域同样选中', async () => {
		const { wrapper, el, data } = await mountList();
		const row = treeRowElement(data[0]) as HTMLElement;
		fireMouse(row, 'pointerdown', { button: 0, clientX: 60 });
		await nextTick();
		expect(api(el).read()).toBe(data[0]);
		wrapper.unmount();
	});

	it('双击标签文字同样命中行：文件派发 open、folder 切换展开', async () => {
		const { wrapper, el, data } = await mountList();
		let opened: unknown = null;
		api(el).on('open', (e: Event & { value: unknown }) => (opened = e.value));
		el.focus();

		const doubleClick = (target: HTMLElement): void => {
			fireMouse(target, 'pointerdown', { button: 0, clientX: 200, clientY: 10 });
			fireMouse(target, 'pointerup', { button: 0, clientX: 200, clientY: 10 });
			fireMouse(target, 'pointerdown', { button: 0, clientX: 200, clientY: 10 });
			fireMouse(target, 'pointerup', { button: 0, clientX: 200, clientY: 10 });
		};

		doubleClick(labelOf(treeRowElement(data[1]) as HTMLElement));
		expect(opened).toBe(data[1]);

		expect(data[0].expanded).toBe(true);
		doubleClick(labelOf(treeRowElement(data[0]) as HTMLElement));
		expect(data[0].expanded).toBe(false);
		wrapper.unmount();
	});

	it('点击 extras 内的行内按钮不改变选中', async () => {
		const wrapper = mount(YMTreeList, {
			attachTo: document.body,
			props: {
				renderNodeExtras: (_item: unknown, container: HTMLElement) => {
					if (container.querySelector('.visibility-icon') !== null) return;
					const icon = document.createElement('span');
					icon.className = 'visibility-icon';
					container.appendChild(icon);
				}
			}
		});
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();

		api(el).select(data[1]);
		await nextTick();
		const icon = (treeRowElement(data[0]) as HTMLElement).querySelector(
			'.visibility-icon'
		) as HTMLElement;
		expect(icon).not.toBe(null);
		fireMouse(icon, 'pointerdown', { button: 0, clientX: 60 });
		await nextTick();
		expect(api(el).read()).toBe(data[1]);
		wrapper.unmount();
	});
});

describe('YMTreeList duplicate', () => {
	it('duplicate 复制节点到原位后并生成副本后缀名', async () => {
		const { wrapper, el, data } = await mountList();
		const target = data[0].children![0];
		api(el).select(target);
		await nextTick();
		api(el).duplicate(target);
		await nextTick();
		expect(data[0].children!.length).toBe(3);
		const copy = data[0].children![1];
		expect(copy).not.toBe(target);
		expect(copy.id).toBe(target.id);
		expect(copy.name).toBe('Child 3');
		expect(treeRowElement(copy) as HTMLElement).toBeDefined();
		expect(treeRowElement(copy) as HTMLElement).not.toBe(target.element);
		expect(api(el).read()).toBe(copy);
		wrapper.unmount();
	});

	it('duplicate 触发 create record 并选中副本', async () => {
		const { wrapper, el, data } = await mountList();
		const target = data[0].children![0];
		const next = data[0].children![1];
		let record: {
			type: string;
			sItem: TreeData;
			dItem: TreeData;
			insertBefore: boolean;
		} | null = null;
		api(el).on<Event & { value: unknown }>('record', (e) => {
			const r = e.value as {
				type: string;
				sItem: TreeData;
				dItem: TreeData;
				insertBefore: boolean;
			};
			if (r.type === 'create') record = r;
		});
		api(el).select(target);
		await nextTick();
		api(el).duplicate(target);
		await nextTick();
		const copy = data[0].children![1];
		expect(record).toEqual({
			type: 'create',
			sItem: copy,
			dItem: next,
			insertBefore: true
		});
		expect(copy).not.toBe(target);
		expect(api(el).read()).toBe(copy);
		wrapper.unmount();
	});
});
