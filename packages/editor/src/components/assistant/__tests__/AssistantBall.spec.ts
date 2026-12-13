import { beforeEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import AssistantBall from '../AssistantBall.vue';
import { getAssistantUiStore } from '@app/stores/assistant-ui';
import { getEditorStore } from '@app/stores/editor';

beforeEach(() => {
	getEditorStore().setState('open');
	getAssistantUiStore().resetForProject(true);
});

describe('AssistantBall', () => {
	it('项目打开时渲染悬浮球', () => {
		const wrapper = mount(AssistantBall);
		expect(wrapper.find('#ai-assistant-ball').exists()).toBe(true);
		expect(wrapper.text()).toContain('AI');
	});

	it('回车打开面板', async () => {
		const wrapper = mount(AssistantBall);
		await wrapper.find('#ai-assistant-ball').trigger('keydown', { key: 'Enter' });
		expect(getAssistantUiStore().open).toBe(true);
	});

	it('面板打开时隐藏悬浮球', async () => {
		const wrapper = mount(AssistantBall);
		getAssistantUiStore().openPanel();
		await wrapper.vm.$nextTick();
		expect(wrapper.find('#ai-assistant-ball').exists()).toBe(false);
	});
});
