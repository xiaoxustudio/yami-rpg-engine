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

const scriptProposal = [
	'用脚本实现：',
	'```yami-commands',
	'{"commands":[{"id":"script","params":{"script":"for(;;){}"}}]}',
	'```'
].join('\n');

const nativeProposal = [
	'改用内置指令：',
	'```yami-commands',
	'{"commands":[{"id":"comment","params":{"comment":"ok"}}]}',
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
	cases.script = { fields: [] };
	cases.comment = { fields: [] };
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
	EventEditor.commandList = { readRows: () => [] } as never;
	startChatMock.mockReset();
	startChatMock.mockImplementation(
		(
			_config: unknown,
			_messages: unknown,
			handlers: Record<string, (value: never) => void>
		) => {
			const call = startChatMock.mock.calls.length;
			handlers.onDelta((call === 1 ? scriptProposal : nativeProposal) as never);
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
	delete cases.script;
	delete cases.comment;
});

describe('script 优先回退', () => {
	it('首次提案使用 script 时自动改用内置指令重试', () => {
		const store = getAssistantStore();
		store.newSession();
		store.send('生成一段逻辑');

		expect(startChatMock).toHaveBeenCalledTimes(2);
		const assistant = store.messages[1];
		expect(assistant.scriptRetried).toBe(true);
		expect(assistant.proposal?.commands[0].id).toBe('comment');
		expect(assistant.status).toBe('done');

		const secondMessages = startChatMock.mock.calls[1][1] as Array<{
			role: string;
			content: string;
		}>;
		expect(
			secondMessages.some((message) => message.content.includes('优先用内置指令组织流程'))
		).toBe(true);
	});

	it('内置指令与 script 混合时不重试', () => {
		const mixedProposal = [
			'混合实现：',
			'```yami-commands',
			'{"commands":[{"id":"comment","params":{"comment":"step"}},{"id":"script","params":{"script":"for(;;){}"}}]}',
			'```'
		].join('\n');
		startChatMock.mockReset();
		startChatMock.mockImplementation(
			(
				_config: unknown,
				_messages: unknown,
				handlers: Record<string, (value: never) => void>
			) => {
				handlers.onDelta(mixedProposal as never);
				handlers.onDone({ streamId: 's', aborted: false } as never);
				return { streamId: 's', abort: vi.fn() };
			}
		);
		const store = getAssistantStore();
		store.newSession();
		store.send('生成一段逻辑');

		expect(startChatMock).toHaveBeenCalledTimes(1);
		const assistant = store.messages[1];
		expect(assistant.proposal?.commands.map((command) => command.id)).toEqual([
			'comment',
			'script'
		]);
		expect(assistant.scriptRetried).toBeUndefined();
	});

	it('重试后仍使用 script 时保留提案并只重试一次', () => {
		startChatMock.mockReset();
		startChatMock.mockImplementation(
			(
				_config: unknown,
				_messages: unknown,
				handlers: Record<string, (value: never) => void>
			) => {
				handlers.onDelta(scriptProposal as never);
				handlers.onDone({ streamId: 's', aborted: false } as never);
				return { streamId: 's', abort: vi.fn() };
			}
		);
		const store = getAssistantStore();
		store.newSession();
		store.send('生成一段逻辑');

		expect(startChatMock).toHaveBeenCalledTimes(2);
		const assistant = store.messages[1];
		expect(assistant.proposal?.commands[0].id).toBe('script');
		expect(assistant.scriptRetried).toBe(true);
	});
});
