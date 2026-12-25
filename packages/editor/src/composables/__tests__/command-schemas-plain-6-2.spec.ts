import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { Command } from '@app/commands/command-object.ts';
import { CommandSchema } from '@app/commands/schema.ts';
import { Enum } from '@app/enum/enum-window.ts';
import { Window } from '@app/tools/window-object.ts';
import UseItem from '@app/components/commands/UseItem.vue';
import Wait from '@app/components/commands/Wait.vue';
import { useWaitCommandSchema } from '@app/composables/commands/useWaitCommandSchema';
import WaitForVideo from '@app/components/commands/WaitForVideo.vue';
import { useWaitForVideoCommandSchema } from '@app/composables/commands/useWaitForVideoCommandSchema';
import { dataItemsOf } from '@app/__tests__/element-data-read';
import { controlApi } from '@app/__tests__/control-api';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

{
	interface ControlEl extends HTMLElement {
		read(): unknown;
		write(value: unknown): void;
		input(value: unknown): void;
	}

	const getControl = (id: string): ControlEl => controlApi(id) as unknown as ControlEl;

	const target = {
		scrollAndResize: vi.fn(),
		getSelectionPosition: () => ({ x: 100, y: 100 }),
		save: vi.fn()
	};

	describe('useUseItemCommandSchema（useItem 命令表单 composable：insert/edit/save 路径）', () => {
		beforeEach(() => {
			setActivePinia(createPinia());
			Enum.getStringItems = vi.fn(() => [{ name: 'Key 1', value: 'key1' }]) as never;
			Enum.getDefStringId = vi.fn(() => 'key1') as never;
			Window.open = vi.fn();
			Window.close = vi.fn();
		});

		it('onMounted loadItems 填充 mode/wait 选项', async () => {
			const wrapper = mount(UseItem, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const mode = document.getElementById('useItem-mode') as unknown as {
				dataItems?: Array<{ name: string; value: string }>;
			};
			expect(dataItemsOf(mode)).toHaveLength(3);
			wrapper.unmount();
		});

		it('insert 路径：打开窗口并 load 默认 form 到控件 DOM', async () => {
			const wrapper = mount(UseItem, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			CommandSchema.insert(target, 'useItem');
			await wrapper.vm.$nextTick();
			expect(Window.open).toHaveBeenCalledWith('useItem');
			expect(getControl('useItem-actor').read()).toEqual({ type: 'trigger' });
			expect(getControl('useItem-mode').read()).toBe('by-key');
			expect(getControl('useItem-key').read()).toBe('key1');
			expect(getControl('useItem-wait').read()).toBe(false);
			wrapper.unmount();
		});

		it('edit 路径：handler.load 解构 params 到控件 DOM', async () => {
			const wrapper = mount(UseItem, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			CommandSchema.edit(target, {
				id: 'useItem',
				params: {
					actor: { type: 'player' },
					mode: 'by-item',
					item: { type: 'item' },
					wait: true
				}
			});
			await wrapper.vm.$nextTick();
			expect(Window.open).toHaveBeenCalledWith('useItem');
			expect(getControl('useItem-actor').read()).toEqual({ type: 'player' });
			expect(getControl('useItem-mode').read()).toBe('by-item');
			expect(getControl('useItem-item').read()).toEqual({ type: 'item' });
			expect(getControl('useItem-wait').read()).toBe(true);
			wrapper.unmount();
		});

		it('save 路径：用户改控件后经 Command.cases.useItem.save 保存', async () => {
			const wrapper = mount(UseItem, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			Command.cases.useItem.customLoad!({
				actor: { type: 'trigger' },
				mode: 'by-key',
				key: 'key1',
				wait: false
			});
			getControl('useItem-mode').input('by-id');
			getControl('useItem-itemId').input('item1');
			getControl('useItem-wait').input(true);
			const saved = vi.fn();
			Command.save = saved;
			Command.cases.useItem.save!();
			expect(saved).toHaveBeenCalledWith({
				actor: { type: 'trigger' },
				mode: 'by-id',
				itemId: 'item1',
				wait: true
			});
			wrapper.unmount();
		});

		it('save 路径：by-key 空 key 校验失败不保存', async () => {
			const wrapper = mount(UseItem, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			Command.cases.useItem.customLoad!({
				actor: { type: 'trigger' },
				mode: 'by-key',
				key: '',
				wait: false
			});
			const saved = vi.fn();
			Command.save = saved;
			Command.cases.useItem.save!();
			expect(saved).not.toHaveBeenCalled();
			wrapper.unmount();
		});
	});
}
{
	const target = {
		scrollAndResize: vi.fn(),
		getSelectionPosition: () => ({ x: 100, y: 100 }),
		save: vi.fn()
	};

	describe('useWaitCommandSchema（wait 命令表单 composable：form 状态 + insert/edit/save）', () => {
		beforeEach(() => {
			setActivePinia(createPinia());
			Window.open = vi.fn();
			Window.close = vi.fn();
		});

		it('insert 路径：打开窗口并 load 默认 form（v-model 驱动控件）', async () => {
			const wrapper = mount(Wait, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const { form } = useWaitCommandSchema();
			CommandSchema.insert(target, 'wait');
			await wrapper.vm.$nextTick();
			expect(Window.open).toHaveBeenCalledWith('wait');
			expect(form.duration).toBe(1);
			wrapper.unmount();
		});

		it('edit 路径：handler.load 解构 params 到 form（v-model 驱动控件）', async () => {
			const wrapper = mount(Wait, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const { form } = useWaitCommandSchema();
			CommandSchema.edit(target, { id: 'wait', params: { duration: 500 } });
			await wrapper.vm.$nextTick();
			expect(Window.open).toHaveBeenCalledWith('wait');
			expect(form.duration).toBe(500);
			wrapper.unmount();
		});

		it('save 路径：用户改 form 后经 Command.cases.wait.save 保存', async () => {
			const wrapper = mount(Wait, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const { form } = useWaitCommandSchema();
			Command.cases.wait.customLoad!({ duration: 1 });
			form.duration = 800;
			const saved = vi.fn();
			Command.save = saved;
			Command.cases.wait.save!();
			expect(saved).toHaveBeenCalledWith({ duration: 800 });
			wrapper.unmount();
		});
	});
}
{
	const target = {
		scrollAndResize: vi.fn(),
		getSelectionPosition: () => ({ x: 100, y: 100 }),
		save: vi.fn()
	};

	const words: string[] = [];
	const setWords = (): void => {
		words.length = 0;
		Command.words = {
			push: (value: string) => {
				words.push(value);
				return Command.words;
			},
			join: (separator?: string) => words.join(separator ?? '')
		} as never;
	};

	describe('useWaitForVideoCommandSchema（waitForVideo 命令表单 composable：insert/edit/save/parse 路径）', () => {
		beforeEach(() => {
			setActivePinia(createPinia());
			Window.open = vi.fn();
			Window.close = vi.fn();
		});

		it('insert 路径：打开窗口并 load 默认 form', async () => {
			const wrapper = mount(WaitForVideo, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const { form } = useWaitForVideoCommandSchema();
			CommandSchema.insert(target, 'waitForVideo');
			await wrapper.vm.$nextTick();
			expect(Window.open).toHaveBeenCalledWith('waitForVideo');
			expect(form.element).toEqual({ type: 'trigger' });
			wrapper.unmount();
		});

		it('edit 路径：handler.load 解构 params 到 form', async () => {
			const wrapper = mount(WaitForVideo, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const { form } = useWaitForVideoCommandSchema();
			CommandSchema.edit(target, {
				id: 'waitForVideo',
				params: { element: { type: 'player' } }
			});
			await wrapper.vm.$nextTick();
			expect(Window.open).toHaveBeenCalledWith('waitForVideo');
			expect(form.element).toEqual({ type: 'player' });
			wrapper.unmount();
		});

		it('save 路径：form 值经 Command.cases.waitForVideo.save 保存', async () => {
			const wrapper = mount(WaitForVideo, { attachTo: document.body });
			await wrapper.vm.$nextTick();
			const { form } = useWaitForVideoCommandSchema();
			Command.cases.waitForVideo.customLoad!({ element: { type: 'trigger' } });
			form.element = { type: 'global' };
			const saved = vi.fn();
			Command.save = saved;
			Command.cases.waitForVideo.save!();
			expect(saved).toHaveBeenCalledWith({ element: { type: 'global' } });
			wrapper.unmount();
		});

		it('parse 路径：customParse 渲染 element 文本', () => {
			setWords();
			Command.parseElement = vi.fn((e: { type: string }) => `E:${e.type}`) as never;
			const contents = Command.cases.waitForVideo.parse!({ element: { type: 'trigger' } });
			expect(contents).toContainEqual({ text: 'E:trigger' });
		});
	});
}
