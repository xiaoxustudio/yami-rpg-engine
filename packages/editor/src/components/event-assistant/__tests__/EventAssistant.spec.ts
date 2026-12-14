import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { ASSET_DRAG_MIME } from '@app/services/ai/context-index.ts';
import { OBJECT_DRAG_MIME } from '@app/services/ai/object-drag.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantStore } from '@app/stores/assistant';
import EventAssistant from '../EventAssistant.vue';

vi.mock('@app/services/ai/settings.ts', () => ({ openAiSettings: vi.fn() }));

const { openAiSettings } = await import('@app/services/ai/settings.ts');

const configHost = SettingConfig as unknown as { config: Record<string, unknown> };
const originalAiConfig = configHost.config.ai;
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
	delete configHost.config.ai;
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
});

afterAll(() => {
	if (originalAiConfig === undefined) delete configHost.config.ai;
	else configHost.config.ai = originalAiConfig;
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

	it('会话栏支持新建与清空', async () => {
		const store = getAssistantStore();
		const wrapper = mount(EventAssistant);
		const before = store.sessions.length;

		await wrapper.find('#event-ai-session-new').trigger('click');
		expect(store.sessions.length).toBe(before + 1);
		expect(wrapper.find('#event-ai-session-list').exists()).toBe(false);

		store.messages.push({ id: 'm1', role: 'user', content: 'hi', status: 'done' });
		await wrapper.find('#event-ai-session-clear').trigger('click');
		expect(store.messages).toHaveLength(0);
	});

	it('会话列表可切换会话', async () => {
		const store = getAssistantStore();
		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-session-new').trigger('click');
		const previous = store.activeSessionId;
		await wrapper.find('#event-ai-session-new').trigger('click');

		await wrapper.find('#event-ai-session-current').trigger('click');
		const items = wrapper.findAll('#event-ai-session-list .event-ai-session-item');
		expect(items.length).toBeGreaterThanOrEqual(2);
		const target = items.find((item) => item.classes().includes('active'));
		expect(target).toBeDefined();
		const first = items[0];
		await first.trigger('click');
		expect(wrapper.find('#event-ai-session-list').exists()).toBe(false);
		expect(store.activeSessionId).not.toBe(previous);
	});

	it('会话列表支持重命名', async () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		if (store.activeSession) store.activeSession.title = '旧标题';
		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-session-current').trigger('click');
		const row = wrapper
			.findAll('#event-ai-session-list .event-ai-session-row')
			.find((item) => item.classes().includes('active'));
		expect(row).toBeDefined();
		const renameButton = row!.findAll('.event-ai-session-actions button')[0];
		await renameButton.trigger('click');
		const input = row!.find('.event-ai-session-rename');
		expect(input.exists()).toBe(true);
		await input.setValue('新标题');
		await input.trigger('keydown', { key: 'Enter' });
		expect(store.activeSession?.title).toBe('新标题');
	});

	it('会话列表支持确认删除', async () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		const keepId = store.activeSessionId;
		if (store.activeSession) store.activeSession.title = '保留';
		store.newSession();
		const removeId = store.activeSessionId;
		if (store.activeSession) store.activeSession.title = '删除';

		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-session-current').trigger('click');
		const row = wrapper
			.findAll('#event-ai-session-list .event-ai-session-row')
			.find((item) => item.text().includes('删除'));
		expect(row).toBeDefined();
		const buttons = row!.findAll('.event-ai-session-actions button');
		await buttons[buttons.length - 1].trigger('click');
		await row!.find('.event-ai-session-delete-confirm').trigger('click');
		expect(store.sessions.some((session) => session.id === removeId)).toBe(false);
		expect(store.activeSessionId).toBe(keepId);
	});

	it('输入 GUID 时显示对应对象信息', async () => {
		const { Data } = await import('@app/data/data-object.ts');
		const { Command } = await import('@app/commands/command-object.ts');
		const originalPresets = Data.uiPresets;
		const originalUi = Data.ui;
		const originalManifest = Data.manifest;
		const cases = Command.cases as unknown as Record<string, unknown>;
		cases.setButton = { fields: [] };
		Data.uiPresets = {
			'102f385c0ceec6cc': {
				uiId: 'ui-1',
				data: { class: 'button', name: '新的游戏' }
			}
		} as never;
		Data.ui = {
			'ui-1': {
				nodes: [
					{
						name: '按钮窗口',
						presetId: 'w1',
						children: [{ name: '新的游戏', presetId: '102f385c0ceec6cc' }]
					}
				]
			}
		} as never;
		Data.manifest = {
			guidMap: { 'ui-1': { path: 'Assets/UI/标题画面.ui' } }
		} as never;

		const wrapper = mount(EventAssistant);
		await wrapper.find('#event-ai-input').setValue('把 102f385c0ceec6cc 的内容改掉');
		const list = wrapper.find('#event-ai-guid-list');
		expect(list.exists()).toBe(true);
		expect(list.text()).toContain('新的游戏');
		expect(list.text()).toContain('setButton');

		Data.uiPresets = originalPresets;
		Data.ui = originalUi;
		Data.manifest = originalManifest;
		delete cases.setButton;
	});

	it('拖入资源文件加入上下文索引并可移除', async () => {
		const { Data } = await import('@app/data/data-object.ts');
		const originalManifest = Data.manifest;
		Data.manifest = {
			guidMap: {
				a1: {
					path: 'Assets/角色/主角.actor',
					file: { basename: '主角', type: 'actor' }
				}
			}
		} as never;
		const store = getAssistantStore();
		store.clearContextFiles();
		const wrapper = mount(EventAssistant);
		const dataTransfer = {
			types: [ASSET_DRAG_MIME],
			dropEffect: 'none',
			getData: () =>
				JSON.stringify({
					paths: ['Assets/角色/主角.actor'],
					folders: []
				})
		};
		const panel = wrapper.find('#ai-assistant-panel');
		await panel.trigger('dragenter', { dataTransfer });
		expect(wrapper.find('#event-ai-drop-overlay').exists()).toBe(true);
		await panel.trigger('drop', { dataTransfer });
		await wrapper.vm.$nextTick();

		expect(store.contextFiles).toHaveLength(1);
		const row = wrapper.find('#event-ai-index-rows .event-ai-index-row');
		expect(row.exists()).toBe(true);
		expect(row.text()).toContain('主角');
		await row.trigger('click');
		expect(row.find('.event-ai-index-summary').exists()).toBe(true);

		await row.find('.event-ai-index-remove').trigger('click');
		expect(store.contextFiles).toHaveLength(0);
		Data.manifest = originalManifest;
	});

	it('拖入对象列表条目加入上下文索引', async () => {
		const store = getAssistantStore();
		store.clearContextFiles();
		const wrapper = mount(EventAssistant);
		const dataTransfer = {
			types: [OBJECT_DRAG_MIME],
			dropEffect: 'none',
			getData: () =>
				JSON.stringify([
					{
						assetType: 'scene',
						assetId: 'scene-1',
						assetPath: 'Assets/场景.scene',
						kind: 'scene-object',
						id: 'preset-1',
						name: '主角',
						className: 'actor',
						objectPath: ['主角'],
						summary: '场景对象 · actor'
					}
				])
		};
		const panel = wrapper.find('#ai-assistant-panel');
		await panel.trigger('drop', { dataTransfer });
		await wrapper.vm.$nextTick();

		expect(store.contextFiles).toHaveLength(1);
		const row = wrapper.find('#event-ai-index-rows .event-ai-index-row');
		expect(row.text()).toContain('主角');
		expect(row.find('.event-ai-index-kind').exists()).toBe(true);
		await row.find('.event-ai-index-remove').trigger('click');
		expect(store.contextFiles).toHaveLength(0);
	});

	it('用户消息可回退本轮对话', async () => {
		const store = getAssistantStore();
		store.clear();
		store.messages.push(
			{ id: 'u1', role: 'user', content: '第一问', status: 'done' },
			{ id: 'a1', role: 'assistant', content: '第一答', status: 'done' }
		);
		const wrapper = mount(EventAssistant);
		await wrapper.find('.event-ai-rollback').trigger('click');
		expect(wrapper.find('#event-ai-rollback-dialog').exists()).toBe(true);
		const buttons = wrapper.findAll(
			'#event-ai-rollback-dialog .event-ai-rollback-actions button'
		);
		await buttons[0].trigger('click');
		await wrapper.vm.$nextTick();
		await wrapper.vm.$nextTick();
		expect(store.messages).toHaveLength(0);
		expect(wrapper.find('#event-ai-rollback-dialog').exists()).toBe(false);
	});

	it('输入 @ 弹出作用域选项，点击插入引用', async () => {
		const wrapper = mount(EventAssistant);
		const input = wrapper.find('#event-ai-input');
		const element = input.element as HTMLTextAreaElement;
		element.value = '@';
		element.setSelectionRange(1, 1);
		await input.trigger('input');

		expect(wrapper.find('#event-ai-mentions').exists()).toBe(true);
		const items = wrapper.findAll('#event-ai-mentions .event-ai-mention-item');
		expect(items.length).toBeGreaterThanOrEqual(2);
		expect(items[0].text()).toContain('@当前事件');

		await items[0].trigger('mousedown');
		await wrapper.vm.$nextTick();
		expect((input.element as HTMLTextAreaElement).value).toContain('@当前事件');
		expect(wrapper.find('#event-ai-mentions').exists()).toBe(false);
	});

	it('@ 后输入可过滤，Enter 选择当前项', async () => {
		const wrapper = mount(EventAssistant);
		const input = wrapper.find('#event-ai-input');
		const element = input.element as HTMLTextAreaElement;
		element.value = '@检查';
		element.setSelectionRange(3, 3);
		await input.trigger('input');

		const items = wrapper.findAll('#event-ai-mentions .event-ai-mention-item');
		expect(items.length).toBe(1);
		await input.trigger('keydown', { key: 'Enter' });
		await wrapper.vm.$nextTick();
		expect((input.element as HTMLTextAreaElement).value).toContain('@当前检查器对象');
		expect(wrapper.find('#event-ai-mentions').exists()).toBe(false);
	});
});
