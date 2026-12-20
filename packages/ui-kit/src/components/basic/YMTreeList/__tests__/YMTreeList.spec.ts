import { describe, expect, it } from 'vitest';
import { treeListHandleOf } from '@ui-kit/components/basic/YMTreeList/tree-api';

/** 元素只作 DOM；列表方法在句柄上。 */
const api = (el: HTMLElement) => treeListHandleOf(el)!;
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import YMTreeList from '@ui-kit/components/basic/YMTreeList/YMTreeList.vue';
import {
	treeListStatics,
	treeRowCount,
	treeRowElement
} from '@ui-kit/components/basic/YMTreeList/tree-api';
import { getListConfig } from '@ui-kit/utils/list-config';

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
	children: TreeData[];
}

const makeData = (): TreeData[] => [
	{
		id: 'folder1',
		name: 'Folder',
		class: 'folder',
		expanded: true,
		children: [
			{ id: 'child1', name: 'Child A', class: 'file', children: [] },
			{ id: 'child2', name: 'Child B', class: 'file', children: [] }
		]
	},
	{ id: 'item1', name: 'Item 1', class: 'file', children: [] }
];

interface TreeListElement extends HTMLElement {
	[k: string]: unknown;
	bind: (fn: () => TreeData[]) => void;
	update: () => void;
	read: () => TreeData | null;
	select: (item: TreeData) => void;
	unselect: () => void;
	rename: (item: TreeData) => void;
	deleteNode: (item: TreeData) => void;
	addNodeTo: (node: TreeData, parent: TreeData) => void;
	restore: (mode: string, response: unknown) => void;
	searchNodes: (text: string) => void;
	duplicate: () => void;
	on: (name: string, cb: (e: Event & { value: unknown }) => void) => void;
	keydown: () => void;
	pointerdown: () => void;
	dragstart: () => void;
	drop: () => void;
	expandSelection: () => void;
	getItemByProperties: (props: { id: string }) => TreeData | null;
	root: TreeData | null;
	renamable: boolean;
	display: string;
	searchResults: { name: string }[];
}

describe('YMTreeList', () => {
	it('api lives on the handle, not on the root element', async () => {
		const wrapper = mount(YMTreeList, { attrs: { id: 'tl1' } });
		const el = wrapper.element as HTMLElement;
		expect(el.classList.contains('tree-list')).toBe(true);
		const list = treeListHandleOf(el)!;
		for (const name of [
			'bind',
			'read',
			'update',
			'select',
			'unselect',
			'rename',
			'deleteNode',
			'addNodeTo',
			'restore',
			'searchNodes',
			'duplicate',
			'on',
			'keydown',
			'pointerdown',
			'dragstart',
			'drop'
		]) {
			expect(typeof (list as unknown as Record<string, unknown>)[name], name).toBe(
				'function'
			);
		}
		// 契约锁：元素上不再挂列表方法
		for (const name of ['bind', 'update', 'select', 'searchNodes']) {
			expect((el as unknown as Record<string, unknown>)[name], name).toBeUndefined();
		}
	});

	it('bind and update render nodes with indentation', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		expect(treeRowCount(el)).toBe(4);
		const rendered = el.querySelectorAll<HTMLElement & { textIndent?: number }>('.node-item');
		expect(rendered.length).toBe(4);
		expect(rendered[0].textIndent).toBe(0);
		expect(rendered[1].textIndent).toBe(12);
		expect(data[0].parent).toBe(api(el).root);
		expect(data[0].children[0].parent).toBe(data[0]);
	});

	it('select highlights element and read returns item', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		api(el).select(data[1]);
		await nextTick();
		expect(api(el).read()).toBe(data[1]);
		expect((treeRowElement(data[1]) as HTMLElement).classList.contains('selected')).toBe(true);
		api(el).unselect();
		await nextTick();
		expect(api(el).read()).toBe(null);
		expect((treeRowElement(data[1]) as HTMLElement).classList.contains('selected')).toBe(false);
	});

	it('select dispatches select event when enabled', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		let selected: unknown = null;
		api(el).on('select', (e: Event & { value: unknown }) => (selected = e.value));
		api(el).select(data[1]);
		await nextTick();
		expect(selected).toBe(data[1]);
	});

	it('expandSelection toggles folder expansion', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		api(el).select(data[0]);
		await nextTick();
		api(el).expandSelection();
		await nextTick();
		expect(data[0].expanded).toBe(false);
		expect(treeRowCount(el)).toBe(2);
		api(el).expandSelection();
		await nextTick();
		expect(data[0].expanded).toBe(true);
		expect(treeRowCount(el)).toBe(4);
	});

	it('addNodeTo inserts node and expands ancestors', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		const node = { id: 'new', name: 'New Node', class: 'file', children: [] };
		api(el).addNodeTo(node, data[0].children[0]);
		await nextTick();
		expect(data[0].children[0].children).toContain(node);
		expect(api(el).read()).toBe(node);
	});

	it('deleteNode removes node', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		api(el).deleteNode(data[1]);
		await nextTick();
		expect(data).not.toContain(data[1]);
		expect(treeRowCount(el)).toBe(3);
	});

	it('searchNodes filters to matches', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		api(el).searchNodes('Child');
		await nextTick();
		expect(api(el).display).toBe('search');
		expect((api(el).searchResults ?? []).map((i: { name: string }) => i.name)).toEqual([
			'Child A',
			'Child B'
		]);
		api(el).searchNodes('');
		await nextTick();
		expect(api(el).display).toBe('normal');
	});

	it('restore undo create removes node', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		const node = { id: 'new', name: 'New Node', class: 'file', children: [] };
		const response = { type: 'create', sItem: node, dItem: data[0], insertBefore: false };
		api(el).restore('redo', response);
		await nextTick();
		expect(data[0].children).toContain(node);
		api(el).restore('undo', response);
		await nextTick();
		expect(data[0].children).not.toContain(node);
	});

	it('rename via textBox updates item name', async () => {
		const wrapper = mount(YMTreeList, { attachTo: document.body });
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		getListConfig(el).renamable = true;
		el.focus();
		const item = data[1];
		api(el).select(item);
		await nextTick();
		api(el).rename(item);
		await nextTick();
		const textBox = treeListStatics.textBox;
		expect(textBox.parentNode).toBe(treeRowElement(item) as HTMLElement);
		textBox.write('Renamed');
		textBox.input.blur();
		await new Promise((r) => setTimeout(r, 10));
		expect(item.name).toBe('Renamed');
		expect((treeRowElement(item) as HTMLElement).querySelector('.text-box')).toBe(null);
	});

	it('getItemByProperties finds nested node', async () => {
		const wrapper = mount(YMTreeList);
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		const data = makeData();
		api(el).bind(() => data);
		await nextTick();
		api(el).update();
		await nextTick();
		const found = api(el).getItemByProperties({ id: 'child2' });
		expect(found).toBe(data[0].children[1]);
	});
});

describe('renderNodeExtras', () => {
	it('节点创建时渲染 extras 容器与内容', async () => {
		const wrapper = mount(YMTreeList, {
			props: {
				renderNodeExtras: (item: unknown, container: HTMLElement) => {
					const node = item as { class: string; key?: string };
					const div = document.createElement('div');
					div.className = 'extras-test';
					div.textContent = node.class === 'folder' ? 'star' : 'key=' + (node.key ?? '');
					container.appendChild(div);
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
		const folders = el.querySelectorAll('.tree-node-extras');
		expect(folders.length).toBe(4);
		expect(folders[0].querySelector('.extras-test')!.textContent).toBe('star');
		wrapper.unmount();
	});

	it('更新时重新调用 renderNodeExtras', async () => {
		let renderCount = 0;
		const wrapper = mount(YMTreeList, {
			props: {
				renderNodeExtras: () => {
					renderCount++;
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
		renderCount = 0;
		api(el).update();
		await nextTick();
		expect(renderCount).toBeGreaterThan(0);
		wrapper.unmount();
	});
});
