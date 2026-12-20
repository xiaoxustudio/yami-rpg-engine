import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { treeListHandleOf } from '@ui-kit/components/basic/YMTreeList/tree-api';

/** 元素只作 DOM；列表方法在句柄上。 */
const api = (el: HTMLElement) => treeListHandleOf(el)!;
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import YMTreeList from '@ui-kit/components/basic/YMTreeList/YMTreeList.vue';
import { setTreeItemClass } from '@ui-kit/components/basic/YMTreeList/tree-api';
import { getListConfig } from '@ui-kit/utils/list-config';

interface TreeData {
	id: string;
	name: string;
	class: string;
	parent?: TreeData | null;
	children?: TreeData[];
}

interface TreeListElement extends HTMLElement {
	bind: (fn: () => TreeData[]) => void;
	update: () => void;
	updateItemName: (item: unknown) => void;
	renderState: { rows: { value: unknown[] } };
}

const mockHeight = (el: HTMLElement): void => {
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true });
};

const makeData = (): TreeData[] => [
	{ id: 'n0', name: 'Node 0', class: 'file' },
	{ id: 'n1', name: 'Node 1', class: 'file' },
	{ id: 'n2', name: 'Node 2', class: 'file' }
];

const mountList = async (
	data: TreeData[]
): Promise<{ el: TreeListElement; unmount: () => void }> => {
	const wrapper = mount(YMTreeList, { attachTo: document.body });
	const el = wrapper.element as unknown as TreeListElement;
	mockHeight(el);
	api(el).bind(() => data);
	api(el).update();
	await nextTick();
	return { el, unmount: () => wrapper.unmount() };
};

let warnSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

const recursionWarnings = (): string[] =>
	[...warnSpy.mock.calls, ...errorSpy.mock.calls]
		.map((call) => call.map(String).join(' '))
		.filter((text) => text.includes('Maximum recursive updates'));

beforeEach(() => {
	document.body.innerHTML = '';
	warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
	errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
	warnSpy.mockRestore();
	errorSpy.mockRestore();
	document.body.innerHTML = '';
});

describe('YMTreeList 更新路径幂等性', () => {
	it('updater 每次注册同一个 class 不会造成递归更新', async () => {
		const data = makeData();
		const { el, unmount } = await mountList(data);

		getListConfig(el).updaters.push((item) => setTreeItemClass(item, 'marked', true));

		api(el).update();
		await nextTick();
		await nextTick();

		expect(recursionWarnings()).toEqual([]);
		expect(el.querySelectorAll('.node-item.marked')).toHaveLength(3);
		unmount();
	});

	it('updater 每次调用 updateItemName（animation-initialize 现场）不会造成递归更新', async () => {
		const data = makeData();
		const { el, unmount } = await mountList(data);

		getListConfig(el).updaters.push((item) => api(el).updateItemName(item as object));

		api(el).update();
		await nextTick();
		await nextTick();

		expect(recursionWarnings()).toEqual([]);
		expect(Array.from(el.querySelectorAll('.node-text')).map((n) => n.textContent)).toEqual([
			'Node 0',
			'Node 1',
			'Node 2'
		]);
		unmount();
	});

	it('updateItemName 在名字真的变了时仍然重派生（幂等不能吃掉刷新）', async () => {
		const data = makeData();
		const { el, unmount } = await mountList(data);

		data[0].name = 'Renamed 0';
		api(el).updateItemName(data[0]);
		await nextTick();

		expect(recursionWarnings()).toEqual([]);
		expect(el.querySelectorAll('.node-text')[0].textContent).toBe('Renamed 0');
		unmount();
	});

	it('creator 注册行 class（command-tip 语义）不会造成递归更新', async () => {
		const data = makeData();
		let creatorCalls = 0;
		const wrapper = mount(YMTreeList, { attachTo: document.body });
		const el = wrapper.element as unknown as TreeListElement;
		mockHeight(el);
		api(el).bind(() => data);
		getListConfig(el).creators.push((item) => {
			creatorCalls += 1;
			setTreeItemClass(item, 'command-suggestion-item', true);
		});

		api(el).update();
		await nextTick();
		await nextTick();

		expect(creatorCalls).toBeGreaterThan(0);
		expect(recursionWarnings()).toEqual([]);
		expect(el.querySelectorAll('.node-item.command-suggestion-item')).toHaveLength(3);
		wrapper.unmount();
	});

	it('idle 状态下重复 update 不产生递归更新', async () => {
		const data = makeData();
		const { el, unmount } = await mountList(data);

		for (let i = 0; i < 5; i++) {
			api(el).update();
			// oxlint-disable-next-line no-await-in-loop
			await nextTick();
		}

		expect(recursionWarnings()).toEqual([]);
		unmount();
	});
});
