import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantStore } from '@app/stores/assistant';
import type { ChatMessage } from '@app/services/ai/types.ts';

const startChatMock = vi.hoisted(() => vi.fn());

vi.mock('@app/services/ai/client.ts', () => ({ startChat: startChatMock }));

const configHost = SettingConfig as unknown as { config: Record<string, unknown> };
const originalAiConfig = configHost.config.ai;
const originalList = EventEditor.list;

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
		systemPromptExtra: '',
		autoApply: false
	};
	EventEditor.list = null as never;
	startChatMock.mockReset();
	startChatMock.mockImplementation(
		(
			_config: unknown,
			_messages: unknown,
			handlers: Record<string, (value: never) => void>
		) => {
			handlers.onDelta('项目里有两个角色。' as never);
			handlers.onDone({ streamId: 's', aborted: false } as never);
			return { streamId: 's', abort: vi.fn() };
		}
	);
});

afterEach(() => {
	if (originalAiConfig === undefined) delete configHost.config.ai;
	else configHost.config.ai = originalAiConfig;
	EventEditor.list = originalList;
});

describe('assistant project mode', () => {
	it('没有打开事件时仍可发送并得到项目级回答', () => {
		const store = getAssistantStore();
		store.clear();
		store.send('这个项目有哪些角色');
		expect(store.errorKind).toBe('');
		expect(store.messages).toHaveLength(2);
		expect(store.messages[0].role).toBe('user');
		expect(store.messages[1].role).toBe('assistant');
		expect(store.messages[1].content).toContain('两个角色');

		const messages = startChatMock.mock.calls[0][1] as Array<{
			role: string;
			content: string;
		}>;
		const system = messages[0].content;
		expect(system).toContain('当前没有打开事件');
		expect(system).toContain('项目文件索引');
		expect(system).not.toContain('指令参数结构（自动解析）');
		expect(system).not.toContain('当用户要求你编写或补全一段事件逻辑时');
	});

	it('没有打开事件时拒绝插入指令提案', () => {
		const store = getAssistantStore();
		store.clear();
		const message: ChatMessage = {
			id: 'm1',
			role: 'assistant',
			content: '',
			status: 'done',
			proposal: {
				eventId: 'event-1',
				rev: 'rev',
				targetLine: 1,
				commands: [{ id: 'showText', params: {} }],
				warnings: []
			}
		};
		const result = store.apply(message);
		expect(result.ok).toBe(false);
		expect(result.message).toContain('事件窗口');
	});

	it('解析 yami-project 操作块并挂到消息上', () => {
		startChatMock.mockImplementation(
			(
				_config: unknown,
				_messages: unknown,
				handlers: Record<string, (value: never) => void>
			) => {
				handlers.onDelta(
					'准备新建角色。\n```yami-project\n{"ops":[{"op":"entity.create","type":"actor","name":"商人"}]}\n```' as never
				);
				handlers.onDone({ streamId: 's', aborted: false } as never);
				return { streamId: 's', abort: vi.fn() };
			}
		);
		const store = getAssistantStore();
		store.clear();
		store.send('帮我新建一个角色');
		const assistant = store.messages[1];
		expect(assistant.content).toBe('准备新建角色。');
		expect(assistant.projectProposal?.ops).toHaveLength(1);
		expect(assistant.projectProposal?.ops[0]).toMatchObject({
			op: 'entity.create',
			type: 'actor',
			name: '商人'
		});
	});
});
