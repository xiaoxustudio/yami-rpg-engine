import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantStore } from '@app/stores/assistant';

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
		commands: [{ id: 'showText', params: { text: 'hi' } }]
	}) as unknown as EventListItem;

beforeEach(() => {
	delete configHost.config.ai;
});

afterEach(() => {
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
	if (originalAiConfig === undefined) delete configHost.config.ai;
	else configHost.config.ai = originalAiConfig;
	vi.restoreAllMocks();
});

describe('assistant store', () => {
	it('未选中事件时仍进入发送流程，未配置时提示配置', () => {
		EventEditor.list = null as never;
		const store = getAssistantStore();
		store.clear();
		store.send('这个项目有哪些角色');
		expect(store.errorKind).toBe('not-configured');
		expect(store.messages).toHaveLength(0);
	});

	it('未配置密钥时给出 not-configured 且不发消息', () => {
		EventEditor.list = { read: () => makeItem() } as never;
		EventEditor.commandList = { readRows: () => [] } as never;
		const store = getAssistantStore();
		store.clear();
		store.send('这个事件做什么');
		expect(store.errorKind).toBe('not-configured');
		expect(store.messages).toHaveLength(0);
	});

	it('空输入不触发任何状态', () => {
		const store = getAssistantStore();
		store.clear();
		store.send('   ');
		expect(store.errorKind).toBe('');
		expect(store.messages).toHaveLength(0);
	});

	it('apply 在 rev 冲突时拒绝并保留提案', () => {
		EventEditor.list = { read: () => makeItem() } as never;
		EventEditor.commandList = {
			readRows: () => [{ index: 0, text: 'a', indent: 0, folded: false }],
			insertCommandsAt: vi.fn(() => [0, 0])
		} as never;
		const store = getAssistantStore();
		store.clear();
		const message: ChatMessage = {
			id: 'm1',
			role: 'assistant',
			content: '',
			status: 'done',
			proposal: {
				eventId: 'event-1',
				rev: 'stale-rev',
				targetLine: 1,
				commands: [{ id: 'showText', params: { text: 'x' } }],
				warnings: []
			}
		};
		store.messages.push(message);
		const result = store.apply(store.messages[0]);
		expect(result.ok).toBe(false);
		expect(store.messages[0].proposal).toBeDefined();
	});

	it('clear 停止会话并清空消息', () => {
		const store = getAssistantStore();
		store.clear();
		expect(store.messages).toHaveLength(0);
		expect(store.status).toBe('idle');
	});
});
