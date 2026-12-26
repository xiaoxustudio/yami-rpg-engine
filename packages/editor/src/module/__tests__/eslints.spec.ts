import { describe, expect, it, vi, afterEach } from 'vitest';
import { treeListOf } from '@app/components/tree-list.ts';

/** 列表方法在句柄上（元素只作 DOM）；两参都吃，迁桥后无需再改。 */
const api = (target: unknown) => (treeListOf(target) ?? (target as ReturnType<typeof treeListOf>))!;
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { CommandList } from '@app/components/command-list.ts';
import {
	applyCommandListInstanceOverride,
	ensureUpdateCommandElementOverride,
	updateCommandElement
} from '@app/module/eslints.ts';
import { YMCommandList, type CommandListApiOptions } from '@open-yami/ui-kit';
import type { YamiElement } from '@app/types/element-api';
import { elementDataOf } from '@app/utils/element-data';

type CommandItemElement = Parameters<typeof updateCommandElement>[0];

const createElement = (dataIndent: number): CommandItemElement => {
	const element = document.createElement('div') as unknown as CommandItemElement;
	element.dataIndent = dataIndent;
	element.pre = document.createElement('div');
	element.lines = [];
	return element;
};

const createFakeThis = (): typeof CommandList & {
	computeTextIndent: (indent: number) => string;
	elements: { count: number; findIndex: (cb: (v: unknown) => boolean) => number };
} => ({
	alphabetCode: /a/,
	highlightedTexts: [],
	highlightTexts: () => {},
	unhighlightTexts: () => {},
	textPointerenter: () => {},
	textPointerleave: () => {},
	prototype: {},
	computeTextIndent: (indent: number) => `${indent * 8}px`,
	elements: { count: 0, findIndex: () => -1 }
});

/** 取渲染出来的行元素。 */
const renderedRows = (el: HTMLElement): (YamiElement & { lines?: HTMLElement[] })[] =>
	Array.from(el.querySelectorAll<YamiElement & { lines?: HTMLElement[] }>('.command-item'));

/** 挂载命令列表组件（行元素由组件渲染）。 */
const mountCommandList = async (options: CommandListApiOptions): Promise<HTMLElement> => {
	const wrapper = mount(YMCommandList, { props: { options } });
	const el = wrapper.element as unknown as HTMLElement;
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
	(el as unknown as { scroll: unknown }).scroll = (): void => {};
	await nextTick();
	return el;
};

describe('eslints updateCommandElement Vue 渲染（command-mark-major / command-line 回归保护）', () => {
	it('经 Vue 渲染 command-mark-major 与 command-line 缩进线', () => {
		const element = createElement(3);
		const fakeThis = createFakeThis();
		updateCommandElement.call(fakeThis, element);

		const marks = element.querySelectorAll('.command-mark-major');
		expect(marks.length).toBe(1);
		expect(marks[0].classList.contains('command-mark-major')).toBe(true);
		expect(element.pre).toBe(marks[0]);

		const lines = element.querySelectorAll('.command-line');
		expect(lines.length).toBe(4);
		expect(element.lines.length).toBe(4);
		lines.forEach((line, i) => {
			expect(line.classList.contains('command-line')).toBe(true);
			expect(element.lines[i]).toBe(line);
			expect((line as HTMLElement).style.marginLeft).toBe(`${i * 8}px`);
		});

		expect(element.children[0]).toBe(element.lines[0]);
		expect(element.children[1]).toBe(element.lines[1]);
		expect(element.children[2]).toBe(element.lines[2]);
		expect(element.children[3]).toBe(element.lines[3]);
		expect(element.children[4]).toBe(marks[0]);
	});

	it('dataIndent 为 0 时仅渲染单条缩进线', () => {
		const element = createElement(0);
		const fakeThis = createFakeThis();
		updateCommandElement.call(fakeThis, element);

		expect(element.querySelectorAll('.command-line').length).toBe(1);
		expect(element.children[0]).toBe(element.lines[0]);
		expect(element.children[1]).toBe(element.pre);
	});

	it('重复更新时 command-mark-major 复用、command-line 行为与原实现一致', () => {
		const element = createElement(2);
		const fakeThis = createFakeThis();
		updateCommandElement.call(fakeThis, element);
		const oldLines = [...element.lines];
		const oldPre = element.pre;
		element.dataIndent = 1;
		updateCommandElement.call(fakeThis, element);

		expect(element.querySelectorAll('.command-mark-major').length).toBe(1);
		expect(element.pre).toBe(oldPre);
		expect(element.lines.length).toBe(2);
		element.lines.forEach((line, i) => {
			expect(line.classList.contains('command-line')).toBe(true);
			expect((line as HTMLElement).style.marginLeft).toBe(`${i * 8}px`);
		});
		expect(oldLines.every((line) => line.parentNode === element)).toBe(true);
		expect(element.children[0]).toBe(element.lines[0]);
		expect(element.children[1]).toBe(element.lines[1]);
		expect(element.children[element.children.length - 1]).toBe(element.pre);
	});
});

describe('eslints 折叠线显示（区块竖线收尾）', () => {
	const makeLine = (): HTMLElement => {
		const line = document.createElement('span');
		line.className = 'command-line';
		return line;
	};
	const makeItem = (dataIndent: number, opts: { fold?: boolean } = {}) => {
		const e = document.createElement('div') as unknown as {
			dataIndent: number;
			lines: HTMLElement[];
			fold?: boolean;
			dataItem?: object | null;
			dataKey?: boolean;
			classList: DOMTokenList;
		};
		e.dataIndent = dataIndent;
		e.dataItem = {};
		e.lines = [];
		for (let i = dataIndent; i >= 0; i--) {
			e.lines[i] = makeLine();
		}
		if (opts.fold) {
			e.fold = true;
		}
		return e;
	};
	const dispatchUpdate = (items: unknown[]) => {
		const el = document.createElement('div') as unknown as HTMLElement & {
			elements: unknown[];
		};
		(items as unknown as { count: number }).count = items.length;
		el.elements = items;
		applyCommandListInstanceOverride(el as never);
		el.dispatchEvent(new Event('update'));
	};

	it('顶层块 header line-start；顶层普通行（含最后一行）不显示折叠线', () => {
		const header = makeItem(0, { fold: true });
		const wait = makeItem(0);
		const last = makeItem(0);
		dispatchUpdate([header, wait, last]);
		expect(header.lines[0].classList.contains('line-start')).toBe(true);
		expect(header.lines[0].classList.contains('line-hide')).toBe(false);
		expect(wait.lines[0].classList.contains('line-hide')).toBe(true);
		expect(wait.lines[0].classList.contains('line-end')).toBe(false);
		expect(last.lines[0].classList.contains('line-hide')).toBe(true);
		expect(last.lines[0].classList.contains('line-end')).toBe(false);
	});

	it('子块最后一行（indent 2，后面回顶层）最深线隐藏且父线收尾', () => {
		const header = makeItem(0, { fold: true });
		const last = makeItem(2);
		const top = makeItem(0);
		dispatchUpdate([header, last, top]);
		expect(last.lines[2].classList.contains('line-hide')).toBe(true);
		expect(last.lines[2].classList.contains('line-end')).toBe(false);
		expect(last.lines[1].classList.contains('line-end')).toBe(true);
		expect(last.lines[0].classList.contains('line-end')).toBe(false);
	});

	it('块内中间行最深线隐藏、父线竖线延续；块末行最深线隐藏但父线保留；顶层普通行不显示', () => {
		const header = makeItem(0, { fold: true });
		const mid = makeItem(1);
		const tail = makeItem(1);
		const nextTop = makeItem(0);
		dispatchUpdate([header, mid, tail, nextTop]);
		expect(mid.lines[1].classList.contains('line-hide')).toBe(true);
		expect(mid.lines[0].classList.contains('line-end')).toBe(false);
		expect(tail.lines[1].classList.contains('line-hide')).toBe(true);
		expect(tail.lines[1].classList.contains('line-end')).toBe(false);
		expect(tail.lines[0].classList.contains('line-end')).toBe(false);
		expect(nextTop.lines[0].classList.contains('line-hide')).toBe(true);
		expect(nextTop.lines[0].classList.contains('line-end')).toBe(false);
	});

	it('列表末尾为顶层普通项时不显示折叠线', () => {
		const a = makeItem(0);
		const b = makeItem(0);
		dispatchUpdate([a, b]);
		expect(a.lines[0].classList.contains('line-hide')).toBe(true);
		expect(b.lines[0].classList.contains('line-hide')).toBe(true);
		expect(b.lines[0].classList.contains('line-end')).toBe(false);
	});
});

describe('eslints getSelectionPosition（命令控件定位）', () => {
	interface PositionList extends HTMLElement {
		getSelectionPosition?: () => { x: number; y: number } | null;
	}

	/** 造一个「命令列表」：`active` 走元素数据（api 的 CommandListData），行是渲染出来的 `.command-item` */
	const makeList = (options: {
		active?: number | null;
		renderedIndexes?: number[];
		rects?: Record<number, { x: number; y: number }>;
	}): PositionList => {
		const list = document.createElement('div') as PositionList;
		document.body.appendChild(list);
		elementDataOf<{ active?: number | null }>(list).active = options.active ?? null;

		const rectOf = (index: number): DOMRect => {
			const point = options.rects?.[index] ?? { x: 0, y: 0 };
			return { ...point, width: 1, height: 20 } as DOMRect;
		};

		for (const index of options.renderedIndexes ?? []) {
			const row = document.createElement('div');
			row.className = 'command-item';
			elementDataOf<{ dataValue?: number }>(row).dataValue = index;
			const pre = document.createElement('span');
			pre.className = 'command-mark-major';
			pre.getBoundingClientRect = () => rectOf(index);
			row.appendChild(pre);
			(row as unknown as { pre: HTMLElement }).pre = pre;
			list.appendChild(row);
		}
		return list;
	};

	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('返回渲染行 pre 的位置（行下标取自元素数据 active）', () => {
		const list = makeList({
			active: 1,
			renderedIndexes: [0, 1],
			rects: { 1: { x: 12, y: 34 } }
		});
		applyCommandListInstanceOverride(list);
		expect(list.getSelectionPosition?.()).toMatchObject({ x: 12, y: 34 });
	});

	it('未选中（active 为 null）时返回 null 而不是抛错', () => {
		const list = makeList({ active: null, renderedIndexes: [0] });
		applyCommandListInstanceOverride(list);
		expect(() => list.getSelectionPosition?.()).not.toThrow();
		expect(list.getSelectionPosition?.()).toBe(null);
	});

	it('活动行未物化时按实测行距外推（滚动后要等 Vue 补丁）', () => {
		const list = makeList({
			active: 3,
			renderedIndexes: [0, 1],
			rects: { 0: { x: 4, y: 0 }, 1: { x: 4, y: 20 } }
		});
		applyCommandListInstanceOverride(list);
		expect(list.getSelectionPosition?.()).toMatchObject({ x: 4, y: 60 });
	});

	it('一行都没渲染时返回 null（未换源/空列表）', () => {
		const list = makeList({ active: 0, renderedIndexes: [] });
		applyCommandListInstanceOverride(list);
		expect(list.getSelectionPosition?.()).toBe(null);
	});
});

describe('eslints + CommandList 集成（Block 块最后一行折叠线）', () => {
	const makeOptions = (): CommandListApiOptions => ({
		command: {
			parse: (item: Record<string, unknown>) => {
				const cmds = item.commands as unknown[] | undefined;
				if (cmds && cmds.length) {
					return [
						{ fold: true },
						{ color: 'normal' },
						{ text: String(item.id) },
						{ children: cmds },
						{ color: 'normal' },
						{ text: String(item.id) + '.end' }
					];
				}
				return [{ color: 'normal' }, { text: String(item.id) }];
			},
			fetchVariables: () => [],
			insert: vi.fn(),
			edit: vi.fn(),
			parseUnlinkedId: (id: string) => id,
			colorizeCodeLines: vi.fn()
		} as CommandListApiOptions['command'],
		clipboard: { write: vi.fn(), read: () => [], has: () => false },
		commandHistory: class {
			save(): void {}
			restore(): void {}
			canUndo(): boolean {
				return false;
			}
			canRedo(): boolean {
				return false;
			}
		} as unknown as CommandListApiOptions['commandHistory'],
		localize: {
			language: 'zh-CN',
			get: (key: string) => key,
			createGetter: () => (key: string) => key
		}
	});

	it('循环块 + 顶层等待 + 最后一行：块 header line-start、块结束行（footer）line-end、顶层普通行隐藏', async () => {
		ensureUpdateCommandElementOverride();
		const el = (await mountCommandList(makeOptions())) as unknown as HTMLElement & {
			write: (data: unknown[]) => void;
			update: () => void;
			elements: {
				count: number;
				[i: number]: HTMLElement & {
					dataIndent: number;
					lines: HTMLElement[];
					dataItem: unknown;
				};
			};
		};
		Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
		Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
		applyCommandListInstanceOverride(el);
		el.write([
			{
				id: 'loop',
				params: {},
				commands: [
					{ id: 'st1', params: {} },
					{ id: 'st2', params: {} }
				]
			},
			{ id: 'wait', params: {} },
			{ id: 'repeat', params: {} }
		]);
		api(el).update();
		el.dispatchEvent(new Event('update'));

		await nextTick();
		await nextTick();
		const realRows: Array<{ dataIndent: number; lines: HTMLElement[] }> = [];
		for (let i = 0; i < el.elements.count; i++) {
			const row = renderedRows(el)[i];
			if (row && row.dataItem !== null && row.lines) {
				realRows.push({ dataIndent: row.dataIndent, lines: row.lines });
			}
		}
		expect(realRows.length).toBe(6);
		const loop = realRows[0];
		const st1 = realRows[1];
		const st2 = realRows[2];
		const loopEnd = realRows[3];
		const wait = realRows[4];
		const repeat = realRows[5];
		expect(loop.dataIndent).toBe(0);
		expect(loop.lines[0].classList.contains('line-start')).toBe(true);
		expect(st1.dataIndent).toBe(1);
		expect(st1.lines[1].classList.contains('line-hide')).toBe(true);
		expect(st1.lines[0].classList.contains('line-end')).toBe(false);
		expect(st1.lines[0].classList.contains('line-hide')).toBe(false);
		expect(st2.lines[1].classList.contains('line-hide')).toBe(true);
		expect(st2.lines[1].classList.contains('line-end')).toBe(false);
		expect(st2.lines[0].classList.contains('line-end')).toBe(false);
		expect(loopEnd.lines[0].classList.contains('line-end')).toBe(true);
		expect(loopEnd.lines[0].classList.contains('line-hide')).toBe(false);
		expect(wait.lines[0].classList.contains('line-hide')).toBe(true);
		expect(repeat.lines[0].classList.contains('line-hide')).toBe(true);
		expect(repeat.lines[0].classList.contains('line-end')).toBe(false);
	});

	it('write 后立即经 resize 应用折叠线（不依赖额外 update 派发）', async () => {
		ensureUpdateCommandElementOverride();
		const el = (await mountCommandList(makeOptions())) as unknown as HTMLElement & {
			write: (data: unknown[]) => void;
			elements: {
				count: number;
				[i: number]: HTMLElement & {
					dataIndent: number;
					lines: HTMLElement[];
					dataItem: unknown;
				};
			};
		};
		Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
		Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
		applyCommandListInstanceOverride(el);
		el.write([
			{
				id: 'loop',
				params: {},
				commands: [{ id: 'st1', params: {} }]
			},
			{ id: 'wait', params: {} }
		]);

		await nextTick();
		await nextTick();
		const rows: Array<{ dataIndent: number; lines: HTMLElement[] }> = [];
		for (let i = 0; i < el.elements.count; i++) {
			const row = renderedRows(el)[i];
			if (row && row.dataItem !== null && row.lines) {
				rows.push({ dataIndent: row.dataIndent, lines: row.lines });
			}
		}
		expect(rows.length).toBe(4);
		expect(rows[0].lines[0].classList.contains('line-start')).toBe(true);
		expect(rows[2].lines[0].classList.contains('line-end')).toBe(true);
		expect(rows[3].lines[0].classList.contains('line-hide')).toBe(true);
		expect(rows[3].lines[0].classList.contains('line-end')).toBe(false);
	});

	it('同一命令多个 children（if 的多分支）：行 key 全唯一，模型与渲染行数一致', async () => {
		ensureUpdateCommandElementOverride();
		const options = makeOptions();
		options.command!.parse = (item: Record<string, unknown>) =>
			item.id === 'if'
				? [
						{ fold: true },
						{ color: 'flow' },
						{ text: 'if' },
						{ children: [{ id: 'a1', params: {} }] },
						{ color: 'flow' },
						{ text: 'else' },
						{ children: [{ id: 'a2', params: {} }] }
					]
				: [{ color: 'normal' }, { text: String(item.id) }];
		const el = (await mountCommandList(options)) as unknown as HTMLElement & {
			write: (data: unknown[]) => void;
			getRowModel: () => { keys: string[] };
		};
		Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
		Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
		applyCommandListInstanceOverride(el);
		el.write([{ id: 'if', params: {} }]);
		await nextTick();
		await nextTick();

		const keys = el.getRowModel().keys;
		expect(keys.length).toBeGreaterThanOrEqual(7);
		expect(keys.filter((key) => key.length === 0)).toEqual([]);
		expect(new Set(keys).size).toBe(keys.length);
		expect(renderedRows(el).length).toBe(keys.length);
	});

	it('滚动后行首 mark 与可见窗口对齐（不会再出现整排缺 ">"）', async () => {
		ensureUpdateCommandElementOverride();
		const el = (await mountCommandList(makeOptions())) as unknown as HTMLElement & {
			write: (data: unknown[]) => void;
			elements: { count: number; start: number } & Array<{ mark?: string }>;
		};
		Object.defineProperty(el, 'clientHeight', { value: 200, configurable: true });
		Object.defineProperty(el, 'innerHeight', { value: 200, configurable: true });
		Object.defineProperty(el, 'scrollTop', { value: 0, configurable: true, writable: true });
		applyCommandListInstanceOverride(el);
		el.write([
			{ id: 'loop', params: {}, commands: [{ id: 's1', params: {} }] },
			{ id: 'w1', params: {} },
			{ id: 'w2', params: {} },
			{ id: 'w3', params: {} },
			{ id: 'w4', params: {} }
		]);
		await nextTick();
		await nextTick();

		// 只保留一条 mark 类：旧实现会把手动加过的 header/footer 一直留在行上
		const markOf = (row: HTMLElement): string | undefined =>
			['header', 'item', 'option', 'footer'].find((mark) => row.classList.contains(mark));

		expect(renderedRows(el).map((row) => markOf(row))).toEqual([
			'header',
			'item',
			'item',
			'footer',
			'item',
			'item',
			'item',
			'item',
			'item'
		]);

		Object.defineProperty(el, 'scrollTop', { value: 40, configurable: true, writable: true });
		el.dispatchEvent(new Event('scroll'));
		await nextTick();
		await nextTick();

		const start = el.elements.start;
		expect(start).toBeGreaterThan(0);
		const rows = renderedRows(el);
		const expected = rows.map((_, i) => el.elements[start + i]?.mark);
		expect(rows.map((row) => markOf(row))).toEqual(expected);
		// 行元素被复用 + 下标错位时，item 行会被盖上 header/footer，CSS 就把 ">" 藏掉了
		rows.forEach((row, i) => {
			expect(row.classList.contains('header'), `第 ${i} 行不该是 header`).toBe(
				expected[i] === 'header'
			);
		});
	});
});
