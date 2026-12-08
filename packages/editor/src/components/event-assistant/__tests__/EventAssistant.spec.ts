import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { getAssistantStore } from '@app/stores/assistant';
import EventAssistant from '../EventAssistant.vue';

vi.mock('@app/services/ai/settings.ts', () => ({ openAiSettings: vi.fn() }));

const { openAiSettings } = await import('@app/services/ai/settings.ts');

const originalList = EventEditor.list;
const originalCommandList = EventEditor.commandList;

const makeItem = (): EventListItem =>
	({
		id: 'event-1',
		name: 'demo',
		filter: 'local',
		type: 'mouseClick',
		event: { type: 'mouseClick', enabled: true, commands: [] },
		commands: []
	}) as unknown as EventListItem;

beforeEach(() => {
	getAssistantStore().clear();
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
});

describe('EventAssistant', () => {
	it('渲染输入框、发送按钮与上下文条', () => {
		const wrapper = mount(EventAssistant);
		expect(wrapper.find('#event-ai-context').exists()).toBe(true);
		expect(wrapper.find('#event-ai-input').exists()).toBe(true);
		expect(wrapper.find('#event-ai-send').exists()).toBe(true);
	});

	it('输入为空时发送按钮禁用，输入后可用', async () => {
		const wrapper = mount(EventAssistant);
		expect(wrapper.find('#event-ai-send').attributes('disabled')).toBeDefined();
		await wrapper.find('#event-ai-input').setValue('这个事件做什么');
		expect(wrapper.find('#event-ai-send').attributes('disabled')).toBeUndefined();
	});

	it('未选中事件时发送显示提示', async () => {
		EventEditor.list = null as never;
		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-input').setValue('这个事件做什么');
		await wrapper.find('#event-ai-send').trigger('click');
		expect(wrapper.find('#event-ai-error').exists()).toBe(true);
		expect(wrapper.find('#event-ai-error').text().length).toBeGreaterThan(0);
	});

	it('设置面板可以打开并覆盖面板', async () => {
		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-config-open').trigger('click');
		expect(wrapper.find('#event-ai-config').exists()).toBe(true);
		expect(wrapper.find('#event-ai-config-baseurl').exists()).toBe(true);
	});

	it('有事件时上下文条显示事件名', async () => {
		EventEditor.list = { read: () => makeItem() } as never;
		EventEditor.commandList = { readRows: () => [] } as never;
		const wrapper = mount(EventAssistant, { props: { active: true } });
		await wrapper.vm.$nextTick();
		expect(wrapper.find('#event-ai-context').text()).toContain('demo');
	});

	it('未配置时显示打开设置按钮并跳转', async () => {
		EventEditor.list = { read: () => makeItem() } as never;
		EventEditor.commandList = { readRows: () => [] } as never;
		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-input').setValue('这个事件做什么');
		await wrapper.find('#event-ai-send').trigger('click');
		await wrapper.vm.$nextTick();

		const button = wrapper.find('#event-ai-open-settings');
		expect(button.exists()).toBe(true);
		await button.trigger('click');
		expect(vi.mocked(openAiSettings)).toHaveBeenCalledTimes(1);
	});
});
