import { ipcMain, type WebContents } from 'electron';
import { CHANNELS } from '../../src/services/ipc/channels.ts';
import type {
	AiChatConfig,
	AiChatRequest,
	AiChatTestResult,
	AiStreamDelta,
	AiStreamDone,
	AiStreamError
} from '../../src/services/ipc/ai-api.ts';
import { requireEditorSender } from '../ipc-security.ts';

const controllers = new Map<string, AbortController>();
const TIMEOUT_MS = 180_000;
const TEST_TIMEOUT_MS = 15_000;

const timeoutOf = (timeoutMs: number | undefined): number =>
	typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
		? timeoutMs
		: TIMEOUT_MS;

const endpointOf = (baseUrl: string): string => {
	const base = baseUrl.trim().replace(/\/+$/, '');
	if (!base) return '';
	return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
};

const send = <T>(webContents: WebContents, channel: string, payload: T): void => {
	if (webContents.isDestroyed()) return;
	webContents.send(channel, payload);
};

const sendDelta = (webContents: WebContents, streamId: string, text: string): void =>
	send(webContents, CHANNELS.send.aiChatDelta, { streamId, text } satisfies AiStreamDelta);

const sendDone = (webContents: WebContents, payload: AiStreamDone): void =>
	send(webContents, CHANNELS.send.aiChatDone, payload);

const sendError = (
	webContents: WebContents,
	streamId: string,
	code: string,
	message: string
): void =>
	send(webContents, CHANNELS.send.aiChatError, {
		streamId,
		code,
		message
	} satisfies AiStreamError);

const readJsonContent = (payload: unknown): string => {
	const json = payload as {
		choices?: Array<{ message?: { content?: unknown } }>;
	} | null;
	const content = json?.choices?.[0]?.message?.content;
	return typeof content === 'string' ? content : '';
};

async function streamSse(
	webContents: WebContents,
	request: AiChatRequest,
	response: Response
): Promise<{ usage?: unknown }> {
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	let usage: unknown;
	for (;;) {
		// oxlint-disable-next-line no-await-in-loop
		const { value, done } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split('\n');
		buffer = lines.pop() ?? '';
		for (const line of lines) {
			const trimmed = line.trim();
			if (!trimmed.startsWith('data:')) continue;
			const payload = trimmed.slice(5).trim();
			if (!payload || payload === '[DONE]') continue;
			let json: unknown;
			try {
				json = JSON.parse(payload);
			} catch {
				continue;
			}
			const chunk = json as {
				choices?: Array<{ delta?: { content?: unknown } }>;
				usage?: unknown;
			};
			const text = chunk.choices?.[0]?.delta?.content;
			if (typeof text === 'string' && text) sendDelta(webContents, request.streamId, text);
			if (chunk.usage) usage = chunk.usage;
		}
	}
	return { usage };
}

async function run(webContents: WebContents, request: AiChatRequest): Promise<void> {
	const endpoint = endpointOf(request.config.baseUrl);
	if (!endpoint) {
		sendError(webContents, request.streamId, 'config', 'baseUrl is empty');
		return;
	}
	const controller = new AbortController();
	controllers.set(request.streamId, controller);
	const timer = setTimeout(() => controller.abort(), timeoutOf(request.config.timeoutMs));
	const streaming = request.config.stream !== false;
	const payload: Record<string, unknown> = {
		model: request.config.model,
		messages: request.messages,
		temperature: request.config.temperature,
		max_tokens: request.config.maxTokens,
		stream: streaming
	};
	const effort = request.config.reasoningEffort;
	if (typeof effort === 'string' && effort.length > 0 && effort !== 'off') {
		payload.reasoning_effort = effort;
	}
	try {
		const response = await fetch(endpoint, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${request.config.apiKey}`
			},
			body: JSON.stringify(payload),
			signal: controller.signal
		});
		if (!response.ok) {
			const detail = await response.text().catch(() => '');
			sendError(
				webContents,
				request.streamId,
				`http-${response.status}`,
				(detail || response.statusText || 'request failed').slice(0, 500)
			);
			return;
		}
		const contentType = response.headers.get('content-type') ?? '';
		if (!streaming || contentType.includes('application/json') || !response.body) {
			const json: unknown = await response.json();
			const text = readJsonContent(json);
			if (text) sendDelta(webContents, request.streamId, text);
			sendDone(webContents, { streamId: request.streamId });
			return;
		}
		const { usage } = await streamSse(webContents, request, response);
		sendDone(webContents, { streamId: request.streamId, usage });
	} catch (error) {
		if (controller.signal.aborted) {
			sendDone(webContents, { streamId: request.streamId, aborted: true });
		} else {
			sendError(
				webContents,
				request.streamId,
				'network',
				(error as Error).message || 'request failed'
			);
		}
	} finally {
		clearTimeout(timer);
		controllers.delete(request.streamId);
	}
}

async function testConnection(config: AiChatConfig): Promise<AiChatTestResult> {
	const endpoint = endpointOf(config.baseUrl);
	if (!endpoint) return { ok: false, message: 'baseUrl is empty' };
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);
	try {
		const response = await fetch(endpoint, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${config.apiKey}`
			},
			body: JSON.stringify({
				model: config.model,
				messages: [{ role: 'user', content: 'ping' }],
				max_tokens: 1,
				stream: false
			}),
			signal: controller.signal
		});
		if (!response.ok) {
			const detail = await response.text().catch(() => '');
			return {
				ok: false,
				message: `HTTP ${response.status} ${detail}`.slice(0, 300).trim()
			};
		}
		await response.json().catch(() => null);
		return { ok: true, message: '' };
	} catch (error) {
		if (controller.signal.aborted) return { ok: false, message: 'timeout' };
		return { ok: false, message: (error as Error).message || 'request failed' };
	} finally {
		clearTimeout(timer);
	}
}

export function registerAiHandlers(): void {
	ipcMain.handle(CHANNELS.invoke.aiChatStart, (event, request: AiChatRequest) => {
		requireEditorSender(event.sender);
		if (!request?.streamId) return { streamId: '' };
		if (!controllers.has(request.streamId)) void run(event.sender, request);
		return { streamId: request.streamId };
	});
	ipcMain.handle(CHANNELS.invoke.aiChatAbort, (event, streamId: string) => {
		requireEditorSender(event.sender);
		const controller = controllers.get(streamId);
		if (!controller) return false;
		controller.abort();
		return true;
	});
	ipcMain.handle(CHANNELS.invoke.aiChatTest, async (event, request: { config: AiChatConfig }) => {
		requireEditorSender(event.sender);
		return testConnection(request.config);
	});
}
