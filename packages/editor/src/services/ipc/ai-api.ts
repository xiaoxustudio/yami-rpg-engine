export interface AiChatConfig {
	baseUrl: string;
	apiKey: string;
	model: string;
	temperature: number;
	maxTokens: number;
	reasoningEffort?: string;
	stream?: boolean;
	timeoutMs?: number;
}

export interface AiChatTestResult {
	ok: boolean;
	message: string;
}

export interface AiChatMessage {
	role: 'system' | 'user' | 'assistant';
	content: string;
}

export interface AiChatRequest {
	streamId: string;
	config: AiChatConfig;
	messages: AiChatMessage[];
}

export interface AiStreamDelta {
	streamId: string;
	text: string;
}

export interface AiStreamDone {
	streamId: string;
	aborted?: boolean;
	usage?: unknown;
}

export interface AiStreamError {
	streamId: string;
	code: string;
	message: string;
}
