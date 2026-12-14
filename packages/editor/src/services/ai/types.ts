export interface AiConfig {
	provider: string;
	baseUrl: string;
	apiKey: string;
	model: string;
	temperature: number;
	maxTokens: number;
	reasoningEffort: string;
	stream: boolean;
	timeoutMs: number;
	allowEventContext: boolean;
	systemPromptExtra: string;
	autoApply: boolean;
	autoResourceIndex: boolean;
	keepFloatingBall: boolean;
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

export interface ProjectAssetRef {
	type: string;
	id: string;
	name: string;
	path: string;
}

export interface ProjectIndex {
	name: string;
	actors: ProjectActorRef[];
	variables: string[];
	events: string[];
	assets?: ProjectAssetRef[];
	truncated: boolean;
}

export interface ProposalCommand {
	id: string;
	params: Record<string, unknown>;
	commands?: ProposalCommand[];
}

export type ProposalAction = 'insert' | 'replace' | 'delete' | 'clear';

export interface ProposalRange {
	start: number;
	end: number;
}

export interface CommandProposal {
	eventId: string;
	rev: string;
	targetLine: number;
	commands: ProposalCommand[];
	warnings: string[];
	action?: ProposalAction;
	range?: ProposalRange;
}

import type { FileProposal } from './file-access.ts';
import type {
	ProjectActionProposal,
	ProjectActionResult,
	ProjectActionWait
} from './project-actions/types.ts';

export interface AiContextFile {
	key?: string;
	path: string;
	id?: string;
	kind?: string;
	name?: string;
	summary?: string;
}

export interface ChatMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	status: 'streaming' | 'done' | 'stopped' | 'error';
	proposal?: CommandProposal;
	fileProposal?: FileProposal;
	projectProposal?: ProjectActionProposal;
	projectResults?: ProjectActionResult[];
	projectExecuted?: boolean;
	projectWait?: ProjectActionWait;
	projectWaitState?: 'decision' | 'condition';
	scriptRetried?: boolean;
	queryRound?: boolean;
	createdAt?: number;
}

export type AssistantStatus = 'idle' | 'streaming' | 'error';
