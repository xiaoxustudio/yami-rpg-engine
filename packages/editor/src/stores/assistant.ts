import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { EventEditor } from '@app/commands/event-editor.ts';
import { applyProposal, isScriptOnly } from '@app/services/ai/apply.ts';
import {
	applyFileOps,
	parseFileProposal,
	parseFileQuery,
	readProjectFile
} from '@app/services/ai/file-access.ts';
import { startChat, type ChatSession } from '@app/services/ai/client.ts';
import { getAiConfig, isAiConfigured } from '@app/services/ai/config.ts';
import {
	buildScriptSnapshot,
	countVisibleLines,
	formatCommandSamples,
	formatProjectCommandSamples,
	getActiveEventItem,
	getProjectName
} from '@app/services/ai/context.ts';
import { buildMessages } from '@app/services/ai/prompt.ts';
import { parseProposal } from '@app/services/ai/proposal.ts';
import { actorNames, buildProjectIndex, findActorDetail } from '@app/services/ai/project.ts';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { pinia } from './pinia';

const MAX_MESSAGES = 40;
const TITLE_LENGTH = 16;

export type AssistantErrorKind = '' | 'no-event' | 'not-configured' | 'failed';

export interface AssistantSession {
	id: string;
	title: string;
	project: string;
	messages: ChatMessage[];
	createdAt: number;
	updatedAt: number;
}

let messageSeed = 0;
let sessionSeed = 0;

const nextMessageId = (): string => `ai-msg-${Date.now()}-${++messageSeed}`;
const nextSessionId = (): string => `ai-session-${Date.now()}-${++sessionSeed}`;

const currentProject = (): string => getProjectName();

const createSession = (project: string): AssistantSession => ({
	id: nextSessionId(),
	title: '',
	project,
	messages: [],
	createdAt: Date.now(),
	updatedAt: Date.now()
});

export const useAssistantStore = defineStore('assistant', () => {
	const project = ref(currentProject());
	const sessions = ref<AssistantSession[]>([createSession(project.value)]);
	const activeSessionId = ref(sessions.value[0].id);
	const status = ref<'idle' | 'streaming'>('idle');
	const errorKind = ref<AssistantErrorKind>('');
	const errorMessage = ref('');
	const stream = shallowRef<ChatSession | null>(null);
	const lastRequest = ref<{ text: string } | null>(null);

	const projectSessions = computed(() =>
		sessions.value.filter((session) => session.project === project.value)
	);
	const activeSession = computed<AssistantSession | null>(
		() => projectSessions.value.find((session) => session.id === activeSessionId.value) ?? null
	);
	const messages = computed<ChatMessage[]>(() => activeSession.value?.messages ?? []);

	const clearErrors = (): void => {
		errorKind.value = '';
		errorMessage.value = '';
	};

	const syncProject = (): void => {
		const next = currentProject();
		if (next === project.value) return;
		project.value = next;
		activeSessionId.value = projectSessions.value[0]?.id ?? '';
	};

	const createActiveSession = (): AssistantSession => {
		const session = createSession(project.value);
		sessions.value.push(session);
		activeSessionId.value = session.id;
		return session;
	};

	const ensureSession = (): AssistantSession => {
		syncProject();
		const current = activeSession.value;
		if (current) return current;
		const existing = projectSessions.value[0];
		if (existing) {
			activeSessionId.value = existing.id;
			return existing;
		}
		return createActiveSession();
	};

	const streamingMessage = (): ChatMessage | null => {
		const list = activeSession.value?.messages ?? [];
		const last = list[list.length - 1];
		return last?.role === 'assistant' && last.status === 'streaming' ? last : null;
	};

	function finish(statusValue: ChatMessage['status']): void {
		const message = streamingMessage();
		if (message) message.status = statusValue;
		stream.value = null;
		status.value = 'idle';
	}

	function newSession(): void {
		stop();
		syncProject();
		createActiveSession();
		clearErrors();
	}

	function switchSession(id: string): void {
		const target = projectSessions.value.find((session) => session.id === id);
		if (!target) return;
		stop();
		activeSessionId.value = id;
		clearErrors();
	}

	const SCRIPT_PRIORITY_HINT =
		'上一次提案整段使用了 script 指令。请优先用内置指令组织流程，script 可以作为其中一步配合使用；' +
		'不要把整段逻辑都写成一个 script。';

	interface RequestContext {
		session: AssistantSession;
		assistant: ChatMessage;
		snapshot: ReturnType<typeof buildScriptSnapshot>;
		index: ReturnType<typeof buildProjectIndex>;
		details: string[];
		history: Array<{ role: 'user' | 'assistant'; content: string }>;
		text: string;
		hint: string;
		includeEventContext: boolean;
		commandSource: unknown;
	}

	function runRequest(context: RequestContext): void {
		const config = getAiConfig();
		status.value = 'streaming';
		stream.value = startChat(
			config,
			buildMessages({
				snapshot: context.snapshot,
				index: context.index,
				actorDetails: context.details,
				history: context.history,
				text: context.text,
				includeEventContext: context.includeEventContext,
				systemPromptExtra: config.systemPromptExtra,
				commandSamples: context.includeEventContext
					? formatCommandSamples(context.commandSource)
					: '',
				projectSamples: context.includeEventContext ? formatProjectCommandSamples() : '',
				systemHint: context.hint
			}),
			{
				onDelta: (delta) => {
					context.assistant.content += delta;
				},
				onDone: (payload) => {
					if (payload.aborted) {
						finish('stopped');
						return;
					}
					const result = parseProposal(context.assistant.content, context.snapshot);
					const fileResult = parseFileProposal(result.body);
					const queryResult = parseFileQuery(fileResult.body);
					const body = queryResult.body;
					context.assistant.content = body;
					if (queryResult.query && !context.assistant.queryRound) {
						context.assistant.queryRound = true;
						const read = queryResult.query.files
							.map((file) => {
								const outcome = readProjectFile(file);
								return `### ${file}\n${outcome.content ?? outcome.error ?? ''}`;
							})
							.join('\n\n');
						context.assistant.content = '';
						runRequest({
							...context,
							history: [
								...context.history,
								{ role: 'user', content: context.text },
								...(body ? [{ role: 'assistant' as const, content: body }] : [])
							],
							text: '（以上是请求读取的文件内容，请继续回答。）',
							hint: `## 文件读取结果\n${read}`
						});
						return;
					}
					if (fileResult.proposal) context.assistant.fileProposal = fileResult.proposal;
					if (
						result.proposal &&
						isScriptOnly(result.proposal.commands) &&
						!context.assistant.scriptRetried
					) {
						context.assistant.scriptRetried = true;
						context.assistant.content = '';
						runRequest({
							...context,
							history: [...context.history, { role: 'user', content: context.text }],
							text: '（请按系统提示修正上一条回答：优先使用内置指令。）',
							hint: SCRIPT_PRIORITY_HINT
						});
						return;
					}
					if (result.proposal) context.assistant.proposal = result.proposal;
					if (result.errors.length > 0) {
						context.assistant.status = 'error';
						errorKind.value = 'failed';
						errorMessage.value = result.errors.join('；');
						stream.value = null;
						status.value = 'idle';
						return;
					}
					if (result.proposal && config.autoApply) {
						const outcome = apply(context.assistant);
						if (outcome.ok) {
							context.assistant.content =
								`${context.assistant.content}\n\n已自动插入到执行内容。`.trim();
						} else {
							errorKind.value = 'failed';
							errorMessage.value = outcome.message ?? '';
						}
					}
					finish('done');
				},
				onError: (failure) => {
					context.assistant.status = 'error';
					if (!context.assistant.content) context.assistant.content = failure.message;
					errorKind.value = 'failed';
					errorMessage.value = failure.message;
					stream.value = null;
					status.value = 'idle';
				}
			}
		);
	}

	function send(text: string, hint = ''): void {
		const content = text.trim();
		if (!content || status.value === 'streaming') return;
		const item = getActiveEventItem();
		if (!item) {
			errorKind.value = 'no-event';
			return;
		}
		const config = getAiConfig();
		if (!isAiConfigured(config)) {
			errorKind.value = 'not-configured';
			return;
		}
		clearErrors();
		lastRequest.value = { text: content };
		const session = ensureSession();
		if (!session.title) session.title = content.slice(0, TITLE_LENGTH);
		session.updatedAt = Date.now();
		const snapshot = buildScriptSnapshot(item);
		const index = buildProjectIndex();
		const includeEventContext = config.allowEventContext !== false;
		const details = includeEventContext
			? actorNames()
					.filter((name) => content.includes(name))
					.slice(0, 3)
					.map((name) => findActorDetail(name))
					.filter(
						(detail): detail is string =>
							typeof detail === 'string' && detail.length > 0
					)
			: [];
		const history = session.messages
			.filter((message) => message.status !== 'error' && message.content)
			.map((message) => ({ role: message.role, content: message.content }));
		session.messages.push({ id: nextMessageId(), role: 'user', content, status: 'done' });
		session.messages.push({
			id: nextMessageId(),
			role: 'assistant',
			content: '',
			status: 'streaming'
		});
		if (session.messages.length > MAX_MESSAGES) {
			session.messages.splice(0, session.messages.length - MAX_MESSAGES);
		}
		const assistant = session.messages[session.messages.length - 1];
		runRequest({
			session,
			assistant,
			snapshot,
			index,
			details,
			history,
			text: content,
			hint,
			includeEventContext,
			commandSource: item.commands
		});
	}

	function stop(): void {
		if (!stream.value) return;
		stream.value.abort();
		finish('stopped');
	}

	const canRetry = computed(() => Boolean(lastRequest.value) && status.value !== 'streaming');

	function retry(): void {
		const last = lastRequest.value;
		if (!last) return;
		const hint = errorMessage.value
			? `上一次提案被拒绝：${errorMessage.value}。请参考当前事件的指令参数结构，修正 params 后重新输出 yami-commands 块。`
			: '';
		send(last.text, hint);
	}

	function apply(message: ChatMessage): { ok: boolean; message?: string } {
		const proposal = message.proposal;
		if (!proposal) return { ok: false, message: '没有可插入的提案' };
		const item = getActiveEventItem();
		if (!item) return { ok: false, message: '左侧未选中事件' };
		const snapshot = buildScriptSnapshot(item);
		const list = EventEditor.commandList as unknown as Parameters<
			typeof applyProposal
		>[1]['list'];
		const outcome = applyProposal(proposal, {
			list,
			eventId: snapshot.eventId,
			rev: snapshot.rev,
			lineCount: countVisibleLines()
		});
		if (!outcome.ok) {
			errorKind.value = 'failed';
			errorMessage.value = outcome.message;
			return { ok: false, message: outcome.message };
		}
		message.proposal = undefined;
		return { ok: true };
	}

	function applyFiles(message: ChatMessage): { ok: boolean; message?: string } {
		const proposal = message.fileProposal;
		if (!proposal) return { ok: false, message: '没有可应用的文件操作' };
		const results = applyFileOps(proposal.ops);
		const failed = results.find((result) => !result.ok);
		message.fileProposal = undefined;
		if (failed) {
			errorKind.value = 'failed';
			errorMessage.value = failed.message ?? '文件操作失败';
			return { ok: false, message: errorMessage.value };
		}
		return { ok: true };
	}

	function clear(): void {
		stop();
		const session = activeSession.value;
		if (session) {
			session.messages = [];
			session.updatedAt = Date.now();
		}
		clearErrors();
	}

	return {
		messages,
		sessions: projectSessions,
		activeSession,
		activeSessionId,
		status,
		errorKind,
		errorMessage,
		canRetry,
		send,
		stop,
		retry,
		apply,
		applyFiles,
		clear,
		newSession,
		switchSession,
		syncProject
	};
});

export function getAssistantStore() {
	return useAssistantStore(pinia);
}
