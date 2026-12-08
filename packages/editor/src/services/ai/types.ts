export interface AiConfig {
	provider: string;
	baseUrl: string;
	apiKey: string;
	model: string;
	temperature: number;
	maxTokens: number;
	stream: boolean;
	timeoutMs: number;
	allowEventContext: boolean;
	systemPromptExtra: string;
}

export interface ScriptLine {
	line: number;
	text: string;
	indent: number;
	folded: boolean;
}

export interface EventScriptSnapshot {
	eventId: string;
	name: string;
	filter: string;
	type: string;
	enabled: boolean;
	rev: string;
	lineCount: number;
	lines: ScriptLine[];
	truncated: boolean;
}

export interface ProjectActorRef {
	id: string;
	name: string;
}

export interface ProjectIndex {
	name: string;
	actors: ProjectActorRef[];
	variables: string[];
	events: string[];
	truncated: boolean;
}

export interface ProposalCommand {
	id: string;
	params: Record<string, unknown>;
	commands?: ProposalCommand[];
}

export interface CommandProposal {
	eventId: string;
	rev: string;
	targetLine: number;
	commands: ProposalCommand[];
	warnings: string[];
}

export interface ChatMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	status: 'streaming' | 'done' | 'stopped' | 'error';
	proposal?: CommandProposal;
}

export type AssistantStatus = 'idle' | 'streaming' | 'error';
