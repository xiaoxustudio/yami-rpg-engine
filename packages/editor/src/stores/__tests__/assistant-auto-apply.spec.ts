import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import { Command } from '@app/commands/command-object.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantStore } from '@app/stores/assistant';

const startChatMock = vi.hoisted(() => vi.fn());

vi.mock('@app/services/ai/client.ts', () => ({ startChat: startChatMock }));

const configHost = SettingConfig as unknown as { config: Record<string, unknown> };
const originalAiConfig = configHost.config.ai;
const originalList = EventEditor.list;
const originalCommandList = EventEditor.commandList;
const cases = Command.cases as unknown as Record<string, unknown>;
const insert = vi.fn(() => [0, 0]);

const proposal = [
	'自动应用测试',
	'```yami-commands',
	'{"commands":[{"id":"comment","params":{"comment":"auto"}}]}',
	'```'
].join('\n');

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
	cases.comment = { fields: [], parse: () => [{ text: 'ok' }] };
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
		systemPromptExtra: '',
		autoApply: true
	};
	EventEditor.list = { read: () => makeItem() } as never;
	EventEditor.commandList = {
		readRows: () => [
			{ index: 0, text: 'a', indent: 0, folded: false },
			{ index: 1, text: '', indent: 0, folded: false }
		],
		insertCommandsAt: insert
	} as never;
	insert.mockClear();
	startChatMock.mockReset();
	startChatMock.mockImplementation(
		(
			_config: unknown,
			_messages: unknown,
			handlers: Record<string, (value: never) => void>
		) => {
			handlers.onDelta(proposal as never);
			handlers.onDone({ streamId: 's', aborted: false } as never);
			return { streamId: 's', abort: vi.fn() };
		}
	);
});

afterEach(() => {
	if (originalAiConfig === undefined) delete configHost.config.ai;
	else configHost.config.ai = originalAiConfig;
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
	delete cases.comment;
});

describe('自动应用提案', () => {
	it('开启自动应用后提案直接写入执行内容', () => {
		const store = getAssistantStore();
		store.newSession();
		store.send('生成逻辑');

		expect(insert).toHaveBeenCalledTimes(1);
		const assistant = store.messages[1];
		expect(assistant.proposal).toBeUndefined();
		expect(assistant.content).toContain('已自动插入到执行内容');
	});

	it('关闭自动应用时保留提案等待用户确认', () => {
		configHost.config.ai = {
			...(configHost.config.ai as Record<string, unknown>),
			autoApply: false
		};
		const store = getAssistantStore();
		store.newSession();
		store.send('生成逻辑');

		expect(insert).not.toHaveBeenCalled();
		const assistant = store.messages[1];
		expect(assistant.proposal?.commands[0].id).toBe('comment');
	});
});
