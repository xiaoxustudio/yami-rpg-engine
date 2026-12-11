import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantStore } from '@app/stores/assistant';
import { getEditorStore } from '@app/stores/editor';

vi.mock('@app/services/ai/client.ts', () => ({
	startChat: vi.fn(() => ({ streamId: 'stream', abort: vi.fn() }))
}));

const configHost = SettingConfig as unknown as { config: Record<string, unknown> };
const originalAiConfig = configHost.config.ai;
const editorStore = getEditorStore();
const originalEditorConfig = editorStore.config;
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
	configHost.config.ai = {
		provider: 'custom',
		baseUrl: 'https://example.test/v1',
		model: 'model',
		apiKey: 'key',
		maxTokens: 100,
		temperature: 0.3,
		reasoningEffort: 'off',
		stream: true,
		timeoutMs: 60000,
		allowEventContext: true,
		systemPromptExtra: ''
	};
	EventEditor.list = { read: () => makeItem() } as never;
	EventEditor.commandList = {
		readRows: () => [{ index: 0, text: 'a', indent: 0, folded: false }],
		insertCommandsAt: vi.fn(() => [0, 0])
	} as never;
	editorStore.setConfig({ project: '项目A' });
});

afterEach(() => {
	editorStore.setConfig(originalEditorConfig as never);
	if (originalAiConfig === undefined) delete configHost.config.ai;
	else configHost.config.ai = originalAiConfig;
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
	vi.clearAllMocks();
});

describe('assistant sessions', () => {
	it('新建会话为空，首条提问作为标题', () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		const sessionId = store.activeSessionId;
		expect(store.messages).toHaveLength(0);

		store.send('这个事件是做什么的');
		expect(store.activeSessionId).toBe(sessionId);
		expect(store.activeSession?.title).toBe('这个事件是做什么的');
		expect(store.messages).toHaveLength(2);
	});

	it('会话按当前项目过滤，切换项目后不串用', () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		expect(store.activeSession?.project).toBe('项目A');

		editorStore.setConfig({ project: '项目B' });
		store.syncProject();
		expect(store.sessions.every((session) => session.project === '项目B')).toBe(true);

		store.newSession();
		expect(store.activeSession?.project).toBe('项目B');

		editorStore.setConfig({ project: '项目A' });
		store.syncProject();
		expect(store.activeSession?.project).toBe('项目A');
	});

	it('清空只影响当前会话，会话本身保留', () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		const sessionId = store.activeSessionId;
		store.messages.push({ id: 'm1', role: 'user', content: 'hi', status: 'done' });
		store.clear();
		expect(store.messages).toHaveLength(0);
		expect(store.activeSessionId).toBe(sessionId);
		expect(store.sessions.some((session) => session.id === sessionId)).toBe(true);
	});

	it('切换会话恢复各自的对话', () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		const first = store.activeSessionId;
		store.messages.push({ id: 'a1', role: 'user', content: 'first', status: 'done' });

		store.newSession();
		const second = store.activeSessionId;
		expect(second).not.toBe(first);
		expect(store.messages).toHaveLength(0);

		store.switchSession(first);
		expect(store.messages.map((message) => message.content)).toEqual(['first']);
		store.switchSession(second);
		expect(store.messages).toHaveLength(0);
	});

	it('重命名会话标题', () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		const id = store.activeSessionId;
		expect(store.renameSession(id, '  新标题  ')).toBe(true);
		expect(store.activeSession?.title).toBe('新标题');
		expect(store.renameSession(id, '   ')).toBe(false);
	});

	it('删除当前会话后切换到其他会话', () => {
		const store = getAssistantStore();
		store.syncProject();
		store.newSession();
		const first = store.activeSessionId;
		store.messages.push({ id: 'a1', role: 'user', content: 'first', status: 'done' });

		store.newSession();
		const second = store.activeSessionId;
		store.deleteSession(second);

		expect(store.sessions.some((session) => session.id === second)).toBe(false);
		expect(store.activeSessionId).not.toBe(second);
		expect(store.activeSession?.id).toBe(first);
	});
});
