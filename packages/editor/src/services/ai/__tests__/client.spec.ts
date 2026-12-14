import { afterEach, describe, expect, it, vi } from 'vitest';
import { startChat } from '@app/services/ai/client.ts';
import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { CHANNELS } from '@app/services/ipc/channels.ts';

type Listener = (event: unknown, payload: unknown) => void;

const originalOn = YamiIpc.events.on;
const originalOff = YamiIpc.events.off;
const originalStart = YamiIpc.invoke.aiChatStart;
const originalAbort = YamiIpc.invoke.aiChatAbort;

const config = {
	baseUrl: 'https://example.com/v1',
	apiKey: 'key',
	model: 'model',
	temperature: 0.3,
	maxTokens: 100
};

const listeners = (): Map<string, Listener> => {
	const found = new Map<string, Listener>();
	const spy = vi.spyOn(YamiIpc.events, 'on');
	spy.mockImplementation((channel, listener) => {
		found.set(channel, listener as Listener);
	});
	return found;
};

afterEach(() => {
	vi.restoreAllMocks();
	YamiIpc.events.on = originalOn;
	YamiIpc.events.off = originalOff;
	YamiIpc.invoke.aiChatStart = originalStart;
	YamiIpc.invoke.aiChatAbort = originalAbort;
});

describe('ai chat client', () => {
	it('只转发本流的 delta，并在 done 后清理监听', () => {
		const found = listeners();
		const off = vi.spyOn(YamiIpc.events, 'off').mockImplementation(() => undefined);
		YamiIpc.invoke.aiChatStart = vi.fn(async () => ({ streamId: '' }));
		const onDelta = vi.fn();
		const onDone = vi.fn();
		const session = startChat(config, [], { onDelta, onDone });

		const delta = found.get(CHANNELS.send.aiChatDelta)!;
		delta({}, { streamId: 'other', text: 'ignore' });
		delta({}, { streamId: session.streamId, text: 'hi' });
		expect(onDelta).toHaveBeenCalledWith('hi');

		const done = found.get(CHANNELS.send.aiChatDone)!;
		done({}, { streamId: session.streamId });
		expect(onDone).toHaveBeenCalledTimes(1);
		expect(off).toHaveBeenCalled();
	});

	it('abort 时清理监听并通知主进程', () => {
		listeners();
		YamiIpc.invoke.aiChatStart = vi.fn(async () => ({ streamId: '' }));
		const abort = vi.fn(async () => true);
		YamiIpc.invoke.aiChatAbort = abort;
		const session = startChat(config, [], {});
		session.abort();
		expect(abort).toHaveBeenCalledWith(session.streamId);
	});

	it('invoke 失败时回调 onError', async () => {
		listeners();
		YamiIpc.invoke.aiChatStart = vi.fn(async () => {
			throw new Error('bridge down');
		});
		const onError = vi.fn();
		startChat(config, [], { onError });
		await vi.waitFor(() => {
			expect(onError).toHaveBeenCalled();
		});
		expect(onError.mock.calls[0][0].message).toContain('bridge down');
	});

	it('错误事件只处理本流', () => {
		const found = listeners();
		vi.spyOn(YamiIpc.events, 'off').mockImplementation(() => undefined);
		YamiIpc.invoke.aiChatStart = vi.fn(async () => ({ streamId: '' }));
		const onError = vi.fn();
		const session = startChat(config, [], { onError });
		const error = found.get(CHANNELS.send.aiChatError)!;
		error({}, { streamId: 'other', code: 'x', message: 'ignore' });
		error({}, { streamId: session.streamId, code: 'http-500', message: 'boom' });
		expect(onError).toHaveBeenCalledTimes(1);
		expect(onError.mock.calls[0][0].code).toBe('http-500');
	});
});
