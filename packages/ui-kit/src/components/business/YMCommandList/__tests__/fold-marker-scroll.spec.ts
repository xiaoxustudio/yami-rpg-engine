import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMCommandList from '@ui-kit/components/business/YMCommandList/YMCommandList.vue';
import type {
	CommandListApiOptions,
	CommandListElementApi
} from '@ui-kit/components/business/YMCommandList/command-api';

/**
 * 命中问题：滚动重建可见行后，折叠把手（`+` / `-`）会丢。
 *
 * 行元素由 Vue 复用：`bindRowElement` 手里的 `node.fold` 可能指向被换掉的旧 span，
 * 于是既不新建把手、`updateCommandElementFold` 又因 `folded` 未变而不写文本 ——
 * 用户看到折叠块只剩空行，只能关掉事件编辑器重进。
 */
class MockHistory {
	save(): void {}
	restore(): void {}
	canUndo(): boolean {
		return false;
	}
	canRedo(): boolean {
		return false;
	}
}

const makeOptions = (): CommandListApiOptions =>
	({
		command: {
			parse: (item: Record<string, unknown>) => {
				const id = String(item.id);
				if (Array.isArray(item.commands) && item.commands.length > 0) {
					return [
						{ fold: true },
						{ color: 'flow' },
						{ text: `B:${id}` },
						{ children: item.commands },
						{ color: 'flow' },
						{ text: `E:${id}` }
					];
				}
				return [{ color: 'normal' }, { text: id }];
			},
			fetchVariables: () => [],
			insert: vi.fn(),
			edit: vi.fn(),
			parseUnlinkedId: (id: string) => id,
			colorizeCodeLines: vi.fn()
		},
		clipboard: { write: vi.fn(), read: () => [], has: () => false },
		commandHistory: MockHistory as unknown as CommandListApiOptions['commandHistory'],
		localize: { language: 'zh-CN', get: (k: string) => k, createGetter: () => (k: string) => k }
	}) as unknown as CommandListApiOptions;

const command = (id: string, commands: unknown[] = [], folded?: boolean) => ({
	id,
	params: {},
	commands,
	...(folded === undefined ? {} : { folded })
});

const mountList = async () => {
	const wrapper = mount(YMCommandList, { props: { options: makeOptions() } });
	const el = wrapper.element as unknown as HTMLElement & CommandListElementApi;
	Object.defineProperty(el, 'clientHeight', { value: 200, configurable: true });
	Object.defineProperty(el, 'scrollTop', { value: 0, configurable: true, writable: true });
	(el as unknown as { scroll: () => void }).scroll = () => {};
	await nextTick();
	return { wrapper, el };
};

const texts = (el: HTMLElement): string[] =>
	Array.from(el.querySelectorAll<HTMLElement>('.command-item')).map(
		(row) => row.textContent ?? ''
	);

const blockText = (el: HTMLElement): string | undefined =>
	texts(el).find((text) => text.includes('B:block'));

const scrollTo = async (el: HTMLElement, top: number): Promise<void> => {
	Object.defineProperty(el, 'scrollTop', { value: top, configurable: true, writable: true });
	el.dispatchEvent(new Event('scroll'));
	await nextTick();
	await nextTick();
};

describe('命令列表：滚动重建可见行后折叠把手不丢', () => {
	it('展开的块滚动后仍显示 "-"，标题文本还在', async () => {
		const { wrapper, el } = await mountList();
		el.write([
			command('filler'),
			command('block', [command('child')]),
			command('tail')
		] as never);
		await nextTick();
		await nextTick();

		expect(blockText(el)).toContain('-B:block');

		await scrollTo(el, 20);

		expect(blockText(el), '滚动后块标题行应仍带折叠把手').toContain('-B:block');

		wrapper.unmount();
	});

	it('折叠的块滚动后仍是 "+"，且子命令不出现', async () => {
		const { wrapper, el } = await mountList();
		el.write([
			command('filler'),
			command('block', [command('child')], true),
			command('tail')
		] as never);
		await nextTick();
		await nextTick();

		expect(blockText(el)).toContain('+B:block');

		await scrollTo(el, 20);

		expect(blockText(el), '滚动后折叠块仍应带 + 把手').toContain('+B:block');
		expect(texts(el).some((text) => text.includes('child'))).toBe(false);

		wrapper.unmount();
	});
});
