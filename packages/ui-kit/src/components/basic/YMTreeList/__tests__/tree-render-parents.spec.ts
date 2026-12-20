import { describe, expect, it } from 'vitest';
import {
	createTreeRenderState,
	flattenRows,
	type TreeRenderState
} from '@ui-kit/components/basic/YMTreeList/tree-render';

type RawNode = { name: string; parent?: unknown; expanded?: boolean; children?: RawNode[] };

const render = (state: TreeRenderState, data: RawNode[], root: unknown = null) =>
	flattenRows(state, {
		display: 'normal',
		data: data as never,
		searchResults: [],
		foldable: false,
		parseName: (item) => String((item as RawNode).name),
		selections: [],
		hintItem: null,
		root: root as never
	});

/**
 * 外部数据（`commands.json` 驱动的命令提示 / 自定义命令列表）没有 `parent` 字段。
 * 渲染必须按遍历位置补上 parent，而不是抛 `No parent!` 把整个列表打断。
 */
describe('flattenRows：外部数据缺 parent 时自愈', () => {
	it('数据被标 initialized 跳过 createParents 时，渲染仍补出 parent 且不抛', () => {
		const state = createTreeRenderState();
		const root = { name: 'root' };
		const data: RawNode[] = [
			{ name: 'a' },
			{ name: 'b', expanded: true, children: [{ name: 'c' }] }
		];

		expect(() => render(state, data, root)).not.toThrow();
		expect(data[0].parent).toBe(root);
		expect(data[1].children![0].parent).toBe(data[1]);
	});

	it('渲染出所有可见行（root 与子节点都出现）', () => {
		const state = createTreeRenderState();
		const data: RawNode[] = [
			{ name: 'a' },
			{ name: 'b', expanded: true, children: [{ name: 'c' }] }
		];
		const rows = render(state, data);
		expect(rows.map((row) => (row.item as RawNode).name)).toEqual(['a', 'b', 'c']);
	});
});
