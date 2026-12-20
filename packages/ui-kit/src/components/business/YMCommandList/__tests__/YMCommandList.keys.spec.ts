import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
	type CommandListApiOptions,
	type CommandListElementApi
} from '@ui-kit/components/business/YMCommandList/command-api';
import YMCommandList from '@ui-kit/components/business/YMCommandList/YMCommandList.vue';
import { rowKeyOf } from '@ui-kit/components/business/YMCommandList/command-render';

interface ListElement extends HTMLElement {
	[k: string]: unknown;
	write: (data: unknown[]) => void;
	update: () => void;
	elements: { count: number } & Record<number, { rowKey?: string }>;
}

const mockHeight = (el: HTMLElement): void => {
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
};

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
			parse: (item: Record<string, unknown>) => [
				{ color: 'normal' },
				{ text: String(item.id) }
			],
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

const makeCommand = (id: string) => ({ id, params: {}, commands: [] });

const mountCommandList = async <T extends HTMLElement = HTMLElement & CommandListElementApi>(
	options: CommandListApiOptions
): Promise<T> => {
	const wrapper = mount(YMCommandList, { props: { options } });
	const el = wrapper.element as unknown as T & { scroll: unknown; clientHeight: number };
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'scrollTop', { value: 0, configurable: true, writable: true });
	el.scroll = (): void => {};
	await nextTick();
	return el;
};

describe('YMCommandList（行 key 接线）', () => {
	it('每行的 rowKey 等于派生层给该命令发的 key', async () => {
		const el = await mountCommandList<ListElement>(makeOptions());
		mockHeight(el);
		el.scroll = vi.fn();
		const commands = [makeCommand('a'), makeCommand('b')];
		el.write(commands);
		await nextTick();
		expect(el.elements[0].rowKey).toBe(rowKeyOf(commands[0]));
		expect(el.elements[1].rowKey).toBe(rowKeyOf(commands[1]));
	});

	it('重复渲染后 key 不变（同一命令对象复用同一 key）', async () => {
		const el = await mountCommandList<ListElement>(makeOptions());
		mockHeight(el);
		el.scroll = vi.fn();
		const commands = [makeCommand('a')];
		el.write(commands);
		await nextTick();
		const before = el.elements[0].rowKey;
		el.update();
		await nextTick();
		expect(el.elements[0].rowKey).toBe(before);
		expect(before).toBe(rowKeyOf(commands[0]));
	});
});
