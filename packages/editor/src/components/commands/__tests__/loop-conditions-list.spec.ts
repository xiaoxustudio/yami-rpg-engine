import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import Loop from '@app/components/commands/Loop.vue';
import { CommandSchema } from '@app/commands/schema.ts';
import { Window } from '@app/tools/window-object.ts';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

/** 与真实窗口一致：`Window.open` 只负责显示，`open` / `closed` 事件由窗口框架派发到根元素 */
const target = {
	scrollAndResize: vi.fn(),
	getSelectionPosition: () => ({ x: 0, y: 0 }),
	save: vi.fn()
};

const loopRoot = (): HTMLElement => document.getElementById('loop') as HTMLElement;
const listBox = (): HTMLElement => document.getElementById('loop-conditions') as HTMLElement;

/** 行只有列表拿到可测量高度时才会真正挂进 DOM（同真实窗口） */
const mockListBox = (): void => {
	const box = listBox();
	Object.defineProperty(box, 'clientHeight', { value: 102, configurable: true });
	Object.defineProperty(box, 'clientWidth', { value: 300, configurable: true });
};

const rowTexts = (): Array<string | null> =>
	Array.from(listBox().querySelectorAll('.param-item')).map((el) => el.textContent);

const openWindow = (): void => {
	loopRoot().dispatchEvent(new Event('open'));
};
const closeWindow = (): void => {
	loopRoot().dispatchEvent(new Event('closed'));
};

describe('loop 条件列表：重复打开同一循环指令', () => {
	let wrapper: ReturnType<typeof mount> | null = null;

	beforeEach(() => {
		setActivePinia(createPinia());
		Window.open = vi.fn();
		Window.close = vi.fn();
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	it('关闭后再次 edit 同一命令，条件列表仍重建出 0 items 行', async () => {
		wrapper = mount(Loop, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		mockListBox();

		// 同一份 params（`conditions` 数组引用不变），模拟对同一循环指令反复双击编辑
		const params = { mode: 'all', conditions: [], commands: [] };
		const command = { id: 'loop', params };

		CommandSchema.edit(target, command as never);
		await wrapper.vm.$nextTick();
		openWindow();
		await wrapper.vm.$nextTick();
		expect(rowTexts()).toEqual(['0 items']);

		// 关闭：真实窗口会派发 closed → onClosed → clear 列表行
		closeWindow();
		await wrapper.vm.$nextTick();
		expect(rowTexts()).toHaveLength(0);

		// 重复打开同一命令：v-model 的数组引用没变，必须仍按 form 重建列表
		CommandSchema.edit(target, command as never);
		await wrapper.vm.$nextTick();
		openWindow();
		await wrapper.vm.$nextTick();
		expect(rowTexts()).toEqual(['0 items']);
	});

	it('打开时按当前 form 重建（带条件时行数 = 条件数 + 汇总行）', async () => {
		wrapper = mount(Loop, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		mockListBox();

		const params = {
			mode: 'all',
			conditions: [
				{
					type: 'number',
					variable: { type: 'local', key: 'hp' },
					operation: 'equal',
					operand: { type: 'constant', value: 1 }
				}
			],
			commands: []
		};
		const command = { id: 'loop', params };

		CommandSchema.edit(target, command as never);
		await wrapper.vm.$nextTick();
		openWindow();
		await wrapper.vm.$nextTick();
		expect(rowTexts()).toHaveLength(2);

		closeWindow();
		await wrapper.vm.$nextTick();

		CommandSchema.edit(target, command as never);
		await wrapper.vm.$nextTick();
		openWindow();
		await wrapper.vm.$nextTick();
		expect(rowTexts()).toHaveLength(2);
	});
});
