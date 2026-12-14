import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import AssistantPanel from '../AssistantPanel.vue';
import { getAssistantStore } from '@app/stores/assistant';
import { getAssistantUiStore } from '@app/stores/assistant-ui';
import { getEditorStore } from '@app/stores/editor';

beforeEach(() => {
	getEditorStore().setState('open');
	getAssistantUiStore().resetForProject(true);
	getAssistantStore();
});

const mountPanel = () => mount(AssistantPanel);

describe('AssistantPanel', () => {
	it('关闭时不渲染面板', () => {
		const wrapper = mountPanel();
		expect(wrapper.find('#ai-assistant').exists()).toBe(false);
	});

	it('打开时渲染标题与关闭按钮', async () => {
		getAssistantUiStore().openPanel();
		const wrapper = mountPanel();
		await flushPromises();
		expect(wrapper.find('#ai-assistant').exists()).toBe(true);
		expect(wrapper.find('#ai-assistant-title').exists()).toBe(true);
		expect(wrapper.find('#ai-assistant-close').exists()).toBe(true);
	});

	it('打开时准备新的对话会话', async () => {
		const store = getAssistantStore();
		const prepare = vi.spyOn(store, 'prepareFreshSession');
		getAssistantUiStore().openPanel();
		const wrapper = mountPanel();
		await flushPromises();
		await flushPromises();
		expect(prepare).toHaveBeenCalled();
		prepare.mockRestore();
		wrapper.unmount();
	});

	it('点击关闭按钮收起面板', async () => {
		getAssistantUiStore().openPanel();
		const wrapper = mountPanel();
		await flushPromises();
		await wrapper.find('#ai-assistant-close').trigger('click');
		expect(getAssistantUiStore().open).toBe(false);
	});
});
