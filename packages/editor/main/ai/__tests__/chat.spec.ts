import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHANNELS } from '../../../src/services/ipc/channels.ts';
import type { AiChatConfig, AiChatRequest } from '../../../src/services/ipc/ai-api.ts';

const electronMocks = vi.hoisted(() => {
	const handlers: Record<string, (...args: never[]) => unknown> = {};
	const ipcMain = {
		handle: vi.fn((channel: string, fn: (...args: never[]) => unknown) => {
			handlers[channel] = fn;
		})
	};
	return { handlers, ipcMain };
});

vi.mock('electron', () => ({ ipcMain: electronMocks.ipcMain }));
vi.mock('../../ipc-security.ts', () => ({
	requireEditorSender: vi.fn()
}));

const { registerAiHandlers } = await import('../chat.ts');

interface SentEvent {
	channel: string;
	payload: Record<string, unknown>;
}

const makeSender = (): {
	isDestroyed: () => boolean;
	send: (channel: string, payload: unknown) => void;
	sent: SentEvent[];
} => {
	const sent: SentEvent[] = [];
	return {
		sent,
		isDestroyed: () => false,
		send: (channel: string, payload: unknown) => {
			sent.push({ channel, payload: payload as Record<string, unknown> });
		}
	};
};

const makeRequest = (overrides: Partial<AiChatRequest> = {}): AiChatRequest => ({
	streamId: 'stream-1',
	config: {
		baseUrl: 'https://example.com/v1',
		apiKey: 'key',
		model: 'model',
		temperature: 0.3,
		maxTokens: 100
	},
	messages: [{ role: 'user', content: 'hello' }],
	...overrides
});

const sseResponse = (chunks: string[]): unknown => ({
	ok: true,
	status: 200,
	statusText: 'OK',
	headers: { get: () => 'text/event-stream' },
	body: {
		getReader: () => {
			let index = 0;
			return {
				read: async () =>
					index < chunks.length
						? { value: new TextEncoder().encode(chunks[index++]), done: false }
						: { value: undefined, done: true }
			};
		}
	},
	text: async () => '',
	json: async () => ({})
});

const start = (sender: ReturnType<typeof makeSender>, request: AiChatRequest): unknown =>
	(
		electronMocks.handlers[CHANNELS.invoke.aiChatStart] as (
			event: { sender: unknown },
			request: AiChatRequest
		) => unknown
	)({ sender }, request);

const abort = (streamId: string): unknown =>
	(
		electronMocks.handlers[CHANNELS.invoke.aiChatAbort] as (
			event: unknown,
			id: string
		) => unknown
	)({}, streamId);

beforeEach(() => {
	registerAiHandlers();
	vi.unstubAllGlobals();
});

describe('main/ai/chat', () => {
	it('解析 SSE 增量并广播 delta / done', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				sseResponse([
					'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
					'data: {"choices":[{"delta":{"content":"世界"}}],"usage":{"total_tokens":3}}\n\n',
					'data: [DONE]\n\n'
				])
			)
		);
		const sender = makeSender();
		start(sender, makeRequest());

		await vi.waitFor(() => {
			expect(sender.sent.some((event) => event.channel === CHANNELS.send.aiChatDone)).toBe(
				true
			);
		});
		const deltas = sender.sent
			.filter((event) => event.channel === CHANNELS.send.aiChatDelta)
			.map((event) => event.payload.text);
		expect(deltas).toEqual(['你好', '世界']);
		const done = sender.sent.find((event) => event.channel === CHANNELS.send.aiChatDone);
		expect(done?.payload.streamId).toBe('stream-1');
	});

	it('HTTP 错误广播错误码', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => ({
				ok: false,
				status: 401,
				statusText: 'Unauthorized',
				headers: { get: () => 'application/json' },
				text: async () => 'bad key',
				json: async () => ({})
			}))
		);
		const sender = makeSender();
		start(sender, makeRequest());

		await vi.waitFor(() => {
			expect(sender.sent.some((event) => event.channel === CHANNELS.send.aiChatError)).toBe(
				true
			);
		});
		const error = sender.sent.find((event) => event.channel === CHANNELS.send.aiChatError);
		expect(error?.payload.code).toBe('http-401');
		expect(String(error?.payload.message)).toContain('bad key');
	});

	it('非流式 JSON 响应也能产出文本', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => ({
				ok: true,
				status: 200,
				statusText: 'OK',
				headers: { get: () => 'application/json' },
				body: null,
				text: async () => '',
				json: async () => ({ choices: [{ message: { content: '完整回答' } }] })
			}))
		);
		const sender = makeSender();
		start(sender, makeRequest());

		await vi.waitFor(() => {
			expect(sender.sent.some((event) => event.channel === CHANNELS.send.aiChatDone)).toBe(
				true
			);
		});
		const delta = sender.sent.find((event) => event.channel === CHANNELS.send.aiChatDelta);
		expect(delta?.payload.text).toBe('完整回答');
	});

	it('缺少接口地址时直接报配置错误', async () => {
		const sender = makeSender();
		start(sender, makeRequest({ config: { ...makeRequest().config, baseUrl: '' } }));
		const error = sender.sent.find((event) => event.channel === CHANNELS.send.aiChatError);
		expect(error?.payload.code).toBe('config');
	});

	it('abort 后广播 aborted 的 done', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				(_url: string, init: { signal?: AbortSignal }) =>
					new Promise((_resolve, reject) => {
						init.signal?.addEventListener('abort', () => {
							reject(new Error('aborted'));
						});
					})
			)
		);
		const sender = makeSender();
		start(sender, makeRequest());
		await vi.waitFor(() => {
			expect(abort('stream-1')).toBe(true);
		});
		await vi.waitFor(() => {
			const done = sender.sent.find((event) => event.channel === CHANNELS.send.aiChatDone);
			expect(done?.payload.aborted).toBe(true);
		});
	});

	it('关闭流式输出时请求体里 stream 为 false', async () => {
		const fetchMock = vi.fn(async (_url: string, _init: { body: string }) => ({
			ok: true,
			status: 200,
			statusText: 'OK',
			headers: { get: () => 'application/json' },
			body: null,
			text: async () => '',
			json: async () => ({ choices: [{ message: { content: 'ok' } }] })
		}));
		vi.stubGlobal('fetch', fetchMock);
		const sender = makeSender();
		start(sender, makeRequest({ config: { ...makeRequest().config, stream: false } }));

		await vi.waitFor(() => {
			expect(sender.sent.some((event) => event.channel === CHANNELS.send.aiChatDone)).toBe(
				true
			);
		});
		const init = fetchMock.mock.calls[0][1] as { body: string };
		expect(JSON.parse(init.body).stream).toBe(false);
	});

	it('测试连接成功与失败', async () => {
		const handler = electronMocks.handlers[CHANNELS.invoke.aiChatTest] as (
			event: unknown,
			request: { config: AiChatConfig }
		) => Promise<{ ok: boolean; message: string }>;

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => ({
				ok: true,
				status: 200,
				headers: { get: () => 'application/json' },
				json: async () => ({}),
				text: async () => ''
			}))
		);
		expect(await handler({}, { config: makeRequest().config })).toEqual({
			ok: true,
			message: ''
		});

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => ({
				ok: false,
				status: 403,
				headers: { get: () => 'application/json' },
				json: async () => ({}),
				text: async () => 'forbidden'
			}))
		);
		const failed = await handler({}, { config: makeRequest().config });
		expect(failed.ok).toBe(false);
		expect(failed.message).toContain('403');
	});

	it('测试连接：空地址与网络异常直接返回失败', async () => {
		const handler = electronMocks.handlers[CHANNELS.invoke.aiChatTest] as (
			event: unknown,
			request: { config: AiChatConfig }
		) => Promise<{ ok: boolean; message: string }>;

		expect(await handler({}, { config: { ...makeRequest().config, baseUrl: '' } })).toEqual({
			ok: false,
			message: 'baseUrl is empty'
		});

		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new Error('boom');
			})
		);
		expect(await handler({}, { config: makeRequest().config })).toEqual({
			ok: false,
			message: 'boom'
		});
	});

	it('缺少 streamId 时不启动请求', () => {
		const sender = makeSender();
		const result = start(sender, makeRequest({ streamId: '' }));
		expect(result).toEqual({ streamId: '' });
		expect(sender.sent).toHaveLength(0);
	});

	it('思考等级非 off 时请求体携带 reasoning_effort', async () => {
		const fetchMock = vi.fn(async (_url: string, _init: { body: string }) => ({
			ok: true,
			status: 200,
			headers: { get: () => 'application/json' },
			body: null,
			text: async () => '',
			json: async () => ({ choices: [{ message: { content: 'ok' } }] })
		}));
		vi.stubGlobal('fetch', fetchMock);
		const sender = makeSender();
		start(
			sender,
			makeRequest({ config: { ...makeRequest().config, reasoningEffort: 'high' } })
		);
		await vi.waitFor(() => {
			expect(sender.sent.some((event) => event.channel === CHANNELS.send.aiChatDone)).toBe(
				true
			);
		});
		expect(JSON.parse(fetchMock.mock.calls[0][1].body).reasoning_effort).toBe('high');

		const offMock = vi.fn(async (_url: string, _init: { body: string }) => ({
			ok: true,
			status: 200,
			headers: { get: () => 'application/json' },
			body: null,
			text: async () => '',
			json: async () => ({ choices: [{ message: { content: 'ok' } }] })
		}));
		vi.stubGlobal('fetch', offMock);
		start(
			sender,
			makeRequest({
				streamId: 'stream-2',
				config: { ...makeRequest().config, reasoningEffort: 'off' }
			})
		);
		await vi.waitFor(() => {
			expect(offMock.mock.calls.length).toBeGreaterThan(0);
		});
		expect(JSON.parse(offMock.mock.calls[0][1].body).reasoning_effort).toBeUndefined();
	});
});
