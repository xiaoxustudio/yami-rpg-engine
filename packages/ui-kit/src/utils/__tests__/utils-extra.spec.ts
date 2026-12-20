import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { INTRGBA, CSSRGBA } from '@ui-kit/utils/color';
import { TreeDataContext } from '@ui-kit/utils/tree-data-context';
import { createScrollListener } from '@ui-kit/utils/scroll-listener';

describe('color-utils', () => {
	it('INTRGBA packs hex to int (little-endian)', () => {
		expect(INTRGBA('11223344')).toBe(0x44332211);
		expect(INTRGBA('00000000')).toBe(0);
		expect(INTRGBA('ffffffff')).toBe(0xffffffff);
	});

	it('CSSRGBA formats rgba string', () => {
		expect(CSSRGBA('10203040')).toBe('rgba(16, 32, 48, 64)');
	});
});

describe('TreeDataContext', () => {
	const data = {
		items: [
			{
				id: 'group1',
				class: 'folder',
				name: 'G1',
				children: [{ id: 'a', class: 'item', name: 'A' }]
			},
			{ id: 'b', class: 'item', name: 'B' }
		],
		settings: { key1: 'group1', key2: '' }
	};

	it('builds itemMap and groupMap', () => {
		const ctx = new TreeDataContext(data, 'items');
		expect(ctx.itemMap['a'].name).toBe('A');
		expect(ctx.itemMap['b'].name).toBe('B');
		expect(ctx.getGroup('group1').groupName).toBe('G1');
		expect(ctx.getGroup('group1').itemList.map((i: { id: string }) => i.id)).toEqual(['a']);
		expect(ctx.getGroup('key1').itemList.map((i: { id: string }) => i.id)).toEqual(['a']);
		expect(ctx.getGroup('key2').groupName).toBe('');
	});

	it('createNoneItem uses localize adapter', () => {
		const ctx = new TreeDataContext(data, 'items', {
			language: '',
			get: (k) => (k === 'common.none' ? '无' : k),
			createGetter: () => () => ''
		});
		expect(ctx.createNoneItem().name).toBe('无');
		const plain = new TreeDataContext(data, 'items');
		expect(plain.createNoneItem().name).toBe('None');
	});

	it('getCachedItems caches builder result', () => {
		const ctx = new TreeDataContext(data, 'items');
		const builder = vi.fn(() => [1, 2, 3]);
		const first = ctx.getCachedItems('x', builder);
		const second = ctx.getCachedItems('x', builder);
		expect(builder).toHaveBeenCalledTimes(1);
		expect(first).toBe(second);
	});
});

describe('scroll-listener', () => {
	beforeEach(() => {
		vi.stubGlobal(
			'requestAnimationFrame',
			vi.fn(() => 1)
		);
		vi.stubGlobal('cancelAnimationFrame', vi.fn());
		vi.stubGlobal('performance', { now: () => 0 });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('add 在 window 上挂 pointermove，remove 摘除同一个 handler 且幂等', () => {
		const addSpy = vi.spyOn(window, 'addEventListener');
		const removeSpy = vi.spyOn(window, 'removeEventListener');
		try {
			const listener = createScrollListener();
			const el = document.createElement('div');
			listener.add(el, 'both', 100, false);
			const handler = addSpy.mock.calls.find((call) => call[0] === 'pointermove')?.[1];
			expect(handler).toBeTypeOf('function');
			listener.remove(el);
			expect(removeSpy).toHaveBeenCalledWith('pointermove', handler);
			// 重复 remove 不应再动 window
			removeSpy.mockClear();
			listener.remove(el);
			expect(removeSpy).not.toHaveBeenCalled();
		} finally {
			addSpy.mockRestore();
			removeSpy.mockRestore();
		}
	});

	it('第二次 add 先摘旧监听再挂新监听（不会叠加）', () => {
		const addSpy = vi.spyOn(window, 'addEventListener');
		const removeSpy = vi.spyOn(window, 'removeEventListener');
		try {
			const listener = createScrollListener();
			const a = document.createElement('div');
			const b = document.createElement('div');
			listener.add(a, 'vertical', 50, true);
			const handler = addSpy.mock.calls.find((call) => call[0] === 'pointermove')?.[1];
			listener.add(b, 'vertical', 50, true);
			expect(removeSpy).toHaveBeenCalledWith('pointermove', handler);
			expect(removeSpy.mock.invocationCallOrder[0]).toBeLessThan(
				addSpy.mock.invocationCallOrder[1]
			);
			// 同一个 pointermove 回调只保留一份，切换目标不累积监听
			const handlers = new Set(
				addSpy.mock.calls.filter((call) => call[0] === 'pointermove').map((call) => call[1])
			);
			expect(handlers.size).toBe(1);
			listener.remove(b);
			listener.remove(a);
		} finally {
			addSpy.mockRestore();
			removeSpy.mockRestore();
		}
	});
});
