import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMCommandList from '@ui-kit/components/business/YMCommandList/YMCommandList.vue';
import type { CommandListApiOptions } from '@ui-kit/components/business/YMCommandList/command-api';

class MockHistory {
	stack: { array: unknown[] }[] = [];
	index = 0;
	save(data: { array?: unknown[] }): void {
		this.stack = this.stack.slice(0, this.index);
		this.stack.push({ array: data.array as unknown[] });
		this.index = this.stack.length;
	}
	restore(): void {}
	canUndo(): boolean {
		return this.index > 0;
	}
	canRedo(): boolean {
		return this.index < this.stack.length;
	}
}

const makeCommand = (id: string) => ({ id, params: {}, commands: [] });

const makeOptions = (): CommandListApiOptions => ({
	command: {
		parse: (item: Record<string, unknown>) => [{ color: 'normal' }, { text: String(item.id) }],
		fetchVariables: () => [],
		insert: vi.fn(),
		edit: vi.fn(),
		parseUnlinkedId: (id: string) => id,
		colorizeCodeLines: vi.fn()
	},
	clipboard: { write: vi.fn(), read: () => [], has: () => false },
	commandHistory: MockHistory as unknown as CommandListApiOptions['commandHistory'],
	localize: {
		language: 'zh-CN',
		get: (key: string) => key,
		createGetter: () => (key: string) => key
	}
});

const mountList = async (): Promise<{
	el: HTMLElement & { write(data: unknown): void; select(index: number): void };
	data: { id: string }[];
}> => {
	const wrapper = mount(YMCommandList, {
		props: { options: makeOptions() },
		attachTo: document.body
	});
	const el = wrapper.element as unknown as HTMLElement & {
		write(data: unknown): void;
		select(index: number): void;
	};
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
	const data = [makeCommand('a'), makeCommand('b'), makeCommand('c')];
	el.write(data);
	await nextTick();
	return { el, data };
};

describe('命令列表：点击获得焦点后 Delete 删除当前指令', () => {
	it('pointerdown 会把焦点显式交给列表（不依赖浏览器默认行为）', async () => {
		const { el } = await mountList();
		const row = el.querySelectorAll<HTMLElement>('.command-item')[1];
		row.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 40 })
		);
		await nextTick();
		expect(document.activeElement).toBe(el);
	});

	it('选中行后按 Delete 删掉该行，并把事件标记为已处理', async () => {
		const { el, data } = await mountList();
		el.focus();
		el.select(1);
		await nextTick();
		const event = new KeyboardEvent('keydown', {
			bubbles: true,
			cancelable: true,
			code: 'Delete',
			key: 'Delete'
		});
		el.dispatchEvent(event);
		await nextTick();
		expect(data.map((item) => item.id)).toEqual(['a', 'c']);
		expect(event.defaultPrevented).toBe(true);
	});
});
