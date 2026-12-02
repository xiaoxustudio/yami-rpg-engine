import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { getSelectorStore } from '@app/stores/selector';

vi.mock('@app/stores/window', () => ({
	getWindowStore: () => ({ open: vi.fn(), close: vi.fn() })
}));

vi.mock('@app/stores/data', async (importOriginal) => {
	const mod = await importOriginal<typeof import('@app/stores/data')>();
	return {
		...mod,
		getDataStore: () => ({ data: { manifest: { guidMap: {} } } })
	};
});

vi.mock('@app/services/file-system/directory-tree', async (importOriginal) => {
	const mod = await importOriginal<typeof import('@app/services/file-system/directory-tree')>();
	return { ...mod, getDirectoryTree: () => ({ getFolder: () => null, assets: null }) };
});

describe('选择器 open：类型过滤写到 body 读的那份句柄', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	const makeSelector = () => {
		const browser = { filters: null as unknown[] | null, update: vi.fn() };
		const nav = { load: vi.fn() };
		const body = { computeGridProperties: vi.fn(), clear: vi.fn() };
		const store = getSelectorStore();
		store.setComponent({
			links: { browser, nav, body, head: { view: { write: vi.fn() } } },
			state: 'closed'
		} as never);
		return { store, browser, nav, body };
	};

	it('filter 落到 links.browser.filters，并触发一次重画', () => {
		const { store, browser } = makeSelector();

		store.open({ read: () => '', filter: 'animation', input: vi.fn() } as never);

		expect(browser.filters).toEqual(['animation']);
		expect(browser.update).toHaveBeenCalled();
	});

	it('没有 filter 时清空过滤（避免沿用上一次的类型白名单）', () => {
		const { store, browser } = makeSelector();

		store.open({ read: () => '', filter: 'animation', input: vi.fn() } as never);
		store.open({ read: () => '', input: vi.fn() } as never);

		expect(browser.filters).toBeNull();
	});
});
