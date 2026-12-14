import type {
	AiChatConfig,
	AiChatMessage,
	AiStreamDelta,
	AiStreamDone,
	AiStreamError
} from '@app/services/ipc/ai-api.ts';
import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { CHANNELS } from '@app/services/ipc/channels.ts';

export interface ChatHandlers {
	onDelta?: (text: string) => void;
	onDone?: (payload: AiStreamDone) => void;
	onError?: (error: AiStreamError) => void;
}

export interface ChatSession {
	streamId: string;
	abort: () => void;
}

let counter = 0;

export function startChat(
	config: AiChatConfig,
	messages: AiChatMessage[],
	handlers: ChatHandlers
): ChatSession {
	const streamId = `ai-${Date.now()}-${++counter}`;
	let finished = false;

	const cleanup = (): void => {
		YamiIpc.events.off(CHANNELS.send.aiChatDelta, handleDelta);
		YamiIpc.events.off(CHANNELS.send.aiChatDone, handleDone);
		YamiIpc.events.off(CHANNELS.send.aiChatError, handleError);
	};

	const handleDelta = (_event: unknown, payload: unknown): void => {
		const data = payload as AiStreamDelta;
		if (!data || data.streamId !== streamId) return;
		handlers.onDelta?.(data.text);
	};

	const handleDone = (_event: unknown, payload: unknown): void => {
		const data = payload as AiStreamDone;
		if (!data || data.streamId !== streamId) return;
		finished = true;
		cleanup();
		handlers.onDone?.(data);
	};

	const handleError = (_event: unknown, payload: unknown): void => {
		const data = payload as AiStreamError;
		if (!data || data.streamId !== streamId) return;
		finished = true;
		cleanup();
		handlers.onError?.(data);
	};

	YamiIpc.events.on(CHANNELS.send.aiChatDelta, handleDelta);
	YamiIpc.events.on(CHANNELS.send.aiChatDone, handleDone);
	YamiIpc.events.on(CHANNELS.send.aiChatError, handleError);

	void YamiIpc.invoke.aiChatStart({ streamId, config, messages }).catch((error: unknown) => {
		if (finished) return;
		finished = true;
		cleanup();
		handlers.onError?.({
			streamId,
			code: 'invoke',
			message: (error as Error)?.message ?? 'request failed'
		});
	});

	return {
		streamId,
		abort: (): void => {
			if (finished) return;
			finished = true;
			cleanup();
			void YamiIpc.invoke.aiChatAbort(streamId);
		}
	};
}
