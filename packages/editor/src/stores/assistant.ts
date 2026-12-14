import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { EventEditor } from '@app/commands/event-editor.ts';
import { Window } from '@app/tools/window-object.ts';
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
	getOpenEventItem,
	getProjectName
} from '@app/services/ai/context.ts';
import { buildMessages } from '@app/services/ai/prompt.ts';
import { extractGuids, formatGuidContext } from '@app/services/ai/guid-index.ts';
import { buildResourceContext } from '@app/services/ai/resource-index/index.ts';
import { formatContextIndex } from '@app/services/ai/context-index.ts';
import {
	captureEventCommands,
	captureFiles,
	captureProjectOp,
	clearAllRollbackJournals,
	clearRollbackJournals,
	finishProjectOp,
	hasRollbackChanges,
	rollbackTurnChanges,
	type RollbackOutcome
} from '@app/services/ai/rollback.ts';
import { parseProposal } from '@app/services/ai/proposal.ts';
import { executeProjectActions } from '@app/services/ai/project-actions/execute.ts';
import { parseProjectActions } from '@app/services/ai/project-actions/registry.ts';
import {
	deleteSession as deleteStoredSession,
	loadSessions as loadStoredSessions,
	saveSession as saveStoredSession
} from '@app/services/ai/session-store.ts';
import { actorNames, buildProjectIndex, findActorDetail } from '@app/services/ai/project.ts';
import type { AiContextFile, ChatMessage } from '@app/services/ai/types.ts';
import { pinia } from './pinia';
import { getEditorStore } from './editor';

const MAX_MESSAGES = 40;
const TITLE_LENGTH = 16;
const MAX_SESSION_TITLE = 60;

const persistenceEnabled = (): boolean => {
	try {
		return import.meta.env.MODE !== 'test';
	} catch {
		return false;
	}
};

export type AssistantErrorKind = '' | 'not-configured' | 'failed';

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
	const contextFiles = ref<AiContextFile[]>([]);
	const pendingNewSession = ref(true);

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
		contextFiles.value = [];
		clearAllRollbackJournals();
		pendingNewSession.value = true;
		const latest = projectSessions.value.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0];
		activeSessionId.value = latest?.id ?? '';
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

	function persist(
		session: AssistantSession | null = activeSession.value,
		allowEmpty = false
	): void {
		if (!persistenceEnabled() || !session) return;
		if (!allowEmpty && session.messages.length === 0) return;
		void saveStoredSession({ ...session, version: 1 }).catch(() => {});
	}

	function finish(statusValue: ChatMessage['status']): void {
		const message = streamingMessage();
		if (message) message.status = statusValue;
		stream.value = null;
		status.value = 'idle';
		persist();
	}

	function newSession(): void {
		stop();
		syncProject();
		createActiveSession();
		pendingNewSession.value = false;
		clearErrors();
	}

	function switchSession(id: string): void {
		const target = projectSessions.value.find((session) => session.id === id);
		if (!target) return;
		stop();
		activeSessionId.value = id;
		pendingNewSession.value = false;
		clearErrors();
	}

	function prepareFreshSession(force = false): void {
		syncProject();
		if (!pendingNewSession.value && !force) return;
		pendingNewSession.value = false;
		const current = activeSession.value;
		if (!current) {
			createActiveSession();
			clearErrors();
			return;
		}
		if (force || current.messages.length > 0) {
			createActiveSession();
			clearErrors();
		}
	}

	const SCRIPT_PRIORITY_HINT =
		'上一次提案整段使用了 script 指令。请优先用内置指令组织流程，script 可以作为其中一步配合使用；' +
		'不要把整段逻辑都写成一个 script。';

	interface RequestContext {
		session: AssistantSession;
		assistant: ChatMessage;
		snapshot: ReturnType<typeof buildScriptSnapshot> | null;
		index: ReturnType<typeof buildProjectIndex>;
		details: string[];
		history: Array<{ role: 'user' | 'assistant'; content: string }>;
		text: string;
		hint: string;
		includeContext: boolean;
		commandSource: unknown;
		guidContext: string;
		resourceContext: string;
		contextIndexContext: string;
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
				includeContext: context.includeContext,
				systemPromptExtra: config.systemPromptExtra,
				commandSamples:
					context.snapshot && context.includeContext
						? formatCommandSamples(context.commandSource)
						: '',
				projectSamples:
					context.snapshot && context.includeContext ? formatProjectCommandSamples() : '',
				guidContext: context.guidContext,
				resourceContext: context.resourceContext,
				contextIndexContext: context.contextIndexContext,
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
					const result = context.snapshot
						? parseProposal(context.assistant.content, context.snapshot)
						: {
								body: context.assistant.content.trim(),
								proposal: null,
								errors: [] as string[]
							};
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
					const projectResult = parseProjectActions(body);
					context.assistant.content = projectResult.body;
					if (projectResult.errors.length > 0) {
						context.assistant.status = 'error';
						errorKind.value = 'failed';
						errorMessage.value = projectResult.errors.join('；');
						stream.value = null;
						status.value = 'idle';
						persist(context.session);
						return;
					}
					if (projectResult.proposal) {
						context.assistant.projectProposal = projectResult.proposal;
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
						persist(context.session);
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
					persist(context.session);
				}
			}
		);
	}

	function send(text: string, hint = ''): void {
		const content = text.trim();
		if (!content || status.value === 'streaming') return;
		const config = getAiConfig();
		if (!isAiConfigured(config)) {
			errorKind.value = 'not-configured';
			return;
		}
		const item = getOpenEventItem();
		clearErrors();
		lastRequest.value = { text: content };
		syncProject();
		if (pendingNewSession.value) prepareFreshSession();
		const session = ensureSession();
		if (!session.title) session.title = content.slice(0, TITLE_LENGTH);
		session.updatedAt = Date.now();
		const snapshot = item ? buildScriptSnapshot(item) : null;
		const index = buildProjectIndex();
		const includeContext = config.allowEventContext !== false;
		const details = includeContext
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
		session.messages.push({
			id: nextMessageId(),
			role: 'user',
			content,
			status: 'done',
			createdAt: Date.now()
		});
		session.messages.push({
			id: nextMessageId(),
			role: 'assistant',
			content: '',
			status: 'streaming',
			createdAt: Date.now()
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
			includeContext,
			commandSource: item?.commands ?? [],
			guidContext: includeContext ? formatGuidContext(extractGuids(content)) : '',
			resourceContext: includeContext ? buildResourceContext(content) : '',
			contextIndexContext: includeContext ? formatContextIndex(contextFiles.value) : ''
		});
	}

	const MAX_CONTEXT_FILES = 24;

	function addContextFiles(files: AiContextFile[]): void {
		const keyOf = (file: AiContextFile): string => file.key || file.path;
		const existing = new Set(contextFiles.value.map(keyOf));
		const added = files.filter((file) => file.path && !existing.has(keyOf(file)));
		if (added.length === 0) return;
		contextFiles.value = [...contextFiles.value, ...added].slice(-MAX_CONTEXT_FILES);
	}

	function removeContextFile(key: string): void {
		contextFiles.value = contextFiles.value.filter((file) => (file.key || file.path) !== key);
	}

	function clearContextFiles(): void {
		contextFiles.value = [];
	}

	function turnIdOf(message: ChatMessage): string {
		const list = activeSession.value?.messages ?? [];
		const index = list.indexOf(message);
		if (index === -1) return '';
		for (let cursor = index; cursor >= 0; cursor--) {
			if (list[cursor].role === 'user') return list[cursor].id;
		}
		return '';
	}

	function turnIdsFrom(message: ChatMessage): string[] {
		const list = activeSession.value?.messages ?? [];
		const index = list.indexOf(message);
		if (index === -1) return [];
		let start = index;
		while (start >= 0 && list[start].role !== 'user') start--;
		if (start < 0) return [];
		return list
			.slice(start)
			.filter((item) => item.role === 'user')
			.map((item) => item.id);
	}

	function rollbackInfo(message: ChatMessage): {
		turns: number;
		hasChanges: boolean;
	} {
		const turnIds = turnIdsFrom(message);
		return {
			turns: turnIds.length,
			hasChanges: turnIds.some((turnId) => hasRollbackChanges(turnId))
		};
	}

	async function rollbackFrom(
		message: ChatMessage,
		revertChanges: boolean
	): Promise<{ removed: number; outcome: RollbackOutcome | null }> {
		stop();
		const session = activeSession.value;
		if (!session) return { removed: 0, outcome: null };
		const index = session.messages.indexOf(message);
		if (index === -1) return { removed: 0, outcome: null };
		let start = index;
		while (start >= 0 && session.messages[start].role !== 'user') start--;
		if (start < 0) return { removed: 0, outcome: null };
		const turnIds = session.messages
			.slice(start)
			.filter((item) => item.role === 'user')
			.map((item) => item.id);
		for (const messageItem of session.messages.slice(start)) {
			waitCancels.get(messageItem.id)?.();
			clearProjectWait(messageItem);
		}
		const outcome = revertChanges ? await rollbackTurnChanges(turnIds) : null;
		if (!revertChanges) clearRollbackJournals(turnIds);
		const removed = session.messages.length - start;
		session.messages.splice(start, removed);
		session.updatedAt = Date.now();
		lastRequest.value = null;
		clearErrors();
		persist(session, true);
		return { removed, outcome };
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
		const item = getOpenEventItem();
		const hint = errorMessage.value
			? item
				? `上一次提案被拒绝：${errorMessage.value}。请参考当前事件的指令参数结构，修正 params 后重新输出 yami-commands 块。`
				: `上一次项目操作被拒绝：${errorMessage.value}。请修正 yami-project 操作后重新输出。`
			: '';
		send(last.text, hint);
	}

	function apply(message: ChatMessage): { ok: boolean; message?: string } {
		const proposal = message.proposal;
		if (!proposal) return { ok: false, message: '没有可插入的提案' };
		const item = getOpenEventItem();
		if (!item) return { ok: false, message: '请先打开事件窗口并选中事件' };
		const snapshot = buildScriptSnapshot(item);
		const turnId = turnIdOf(message);
		if (turnId) captureEventCommands(turnId, item);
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
		persist();
		return { ok: true };
	}

	function applyFiles(message: ChatMessage): { ok: boolean; message?: string } {
		const proposal = message.fileProposal;
		if (!proposal) return { ok: false, message: '没有可应用的文件操作' };
		const turnId = turnIdOf(message);
		if (turnId)
			captureFiles(
				turnId,
				proposal.ops.map((op) => op.path)
			);
		const results = applyFileOps(proposal.ops);
		const failed = results.find((result) => !result.ok);
		message.fileProposal = undefined;
		if (failed) {
			errorKind.value = 'failed';
			errorMessage.value = failed.message ?? '文件操作失败';
			persist();
			return { ok: false, message: errorMessage.value };
		}
		persist();
		return { ok: true };
	}

	const executingProjects = new Set<string>();
	const waitCancels = new Map<string, () => void>();
	const PROJECT_WAIT_TIMEOUT = 5 * 60 * 1000;

	function clearProjectWait(message: ChatMessage): void {
		message.projectWait = undefined;
		message.projectWaitState = undefined;
		waitCancels.delete(message.id);
	}

	function waitMet(wait: NonNullable<ChatMessage['projectWait']>): boolean {
		if (wait.kind === 'close-event') {
			if (Window.isWindowOpen?.('event') !== true) return true;
			return !(EventEditor.data?.some((item) => item.id === wait.id) ?? false);
		}
		return Window.isWindowOpen?.('attribute') !== true;
	}

	function waitForCondition(
		wait: NonNullable<ChatMessage['projectWait']>,
		messageId: string
	): Promise<'met' | 'canceled' | 'timeout'> {
		return new Promise((resolve) => {
			let settled = false;
			let timer: ReturnType<typeof setInterval> | null = null;
			const finish = (result: 'met' | 'canceled' | 'timeout'): void => {
				if (settled) return;
				settled = true;
				if (timer) clearInterval(timer);
				waitCancels.delete(messageId);
				resolve(result);
			};
			waitCancels.set(messageId, () => finish('canceled'));
			const started = Date.now();
			const tick = (): void => {
				if (getEditorStore().state !== 'open') {
					finish('canceled');
					return;
				}
				if (waitMet(wait)) {
					finish('met');
					return;
				}
				if (Date.now() - started > PROJECT_WAIT_TIMEOUT) finish('timeout');
			};
			tick();
			if (!settled) timer = setInterval(tick, 300);
		});
	}

	function applyProjectOutcome(
		message: ChatMessage,
		outcome: Awaited<ReturnType<typeof executeProjectActions>>
	): void {
		message.projectResults = outcome.results;
		if (outcome.status === 'waiting' && outcome.wait) {
			message.projectWait = outcome.wait;
			message.projectWaitState = 'decision';
			message.projectExecuted = false;
			persist();
			return;
		}
		message.projectExecuted = true;
		clearProjectWait(message);
		const failed = outcome.results.find((result) => !result.ok);
		if (failed) {
			errorKind.value = 'failed';
			errorMessage.value = failed.message ?? '项目操作失败';
		} else {
			clearErrors();
		}
		persist();
	}

	async function executeProject(message: ChatMessage): Promise<void> {
		const proposal = message.projectProposal;
		if (!proposal || message.projectExecuted || message.projectWait) return;
		if (executingProjects.has(message.id)) return;
		executingProjects.add(message.id);
		const turnId = turnIdOf(message);
		try {
			const outcome = await executeProjectActions(proposal, {
				onBeforeOp: (op) => captureProjectOp(turnId, op),
				onAfterOp: (op, _index, result) => finishProjectOp(turnId, op, result)
			});
			applyProjectOutcome(message, outcome);
		} finally {
			executingProjects.delete(message.id);
		}
	}

	async function acceptProjectWait(message: ChatMessage): Promise<void> {
		const wait = message.projectWait;
		const proposal = message.projectProposal;
		if (!wait || message.projectWaitState !== 'decision' || !proposal) return;
		if (executingProjects.has(message.id)) return;
		executingProjects.add(message.id);
		const turnId = turnIdOf(message);
		try {
			message.projectWaitState = 'condition';
			persist();
			const condition = await waitForCondition(wait, message.id);
			if (condition !== 'met') {
				message.projectResults = [
					...(message.projectResults ?? []),
					{
						op: 'wait',
						target: wait.name,
						ok: false,
						message:
							condition === 'timeout'
								? '等待超时，已停止后续操作'
								: '已取消等待，后续操作未执行'
					}
				];
				message.projectExecuted = true;
				clearProjectWait(message);
				persist();
				return;
			}
			const outcome = await executeProjectActions(proposal, {
				startIndex: wait.opIndex,
				results: message.projectResults ?? [],
				onBeforeOp: (op) => captureProjectOp(turnId, op),
				onAfterOp: (op, _index, result) => finishProjectOp(turnId, op, result)
			});
			applyProjectOutcome(message, outcome);
		} finally {
			executingProjects.delete(message.id);
		}
	}

	function declineProjectWait(message: ChatMessage): void {
		const wait = message.projectWait;
		if (!wait || message.projectWaitState !== 'decision') return;
		message.projectResults = [
			...(message.projectResults ?? []),
			{ op: 'wait', target: wait.name, ok: false, message: '已拒绝，后续操作未执行' }
		];
		message.projectExecuted = true;
		clearProjectWait(message);
		persist();
	}

	function cancelProjectWait(message: ChatMessage): void {
		waitCancels.get(message.id)?.();
	}

	function clear(): void {
		for (const cancel of waitCancels.values()) cancel();
		waitCancels.clear();
		clearAllRollbackJournals();
		pendingNewSession.value = false;
		stop();
		const session = activeSession.value;
		if (session) {
			session.messages = [];
			session.updatedAt = Date.now();
			persist(session, true);
		}
		clearErrors();
	}

	function renameSession(id: string, title: string): boolean {
		const target = projectSessions.value.find((session) => session.id === id);
		if (!target) return false;
		const next = title.trim().slice(0, MAX_SESSION_TITLE);
		if (!next) return false;
		target.title = next;
		target.updatedAt = Date.now();
		persist(target, true);
		return true;
	}

	function deleteSession(id: string): void {
		const target = sessions.value.find((session) => session.id === id);
		if (!target) return;
		stop();
		sessions.value = sessions.value.filter((session) => session.id !== id);
		if (persistenceEnabled()) {
			void deleteStoredSession(id).catch(() => {});
		}
		if (activeSessionId.value === id) {
			const next = projectSessions.value.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0];
			if (next) activeSessionId.value = next.id;
			else createActiveSession();
		}
		pendingNewSession.value = false;
		clearErrors();
	}

	async function hydrate(): Promise<void> {
		if (!persistenceEnabled()) return;
		try {
			const stored = await loadStoredSessions();
			if (stored.length === 0) return;
			for (const record of stored) {
				const existing = sessions.value.find((session) => session.id === record.id);
				if (existing) {
					if (record.updatedAt > existing.updatedAt) {
						existing.title = record.title;
						existing.project = record.project;
						existing.messages = record.messages;
						existing.createdAt = record.createdAt;
						existing.updatedAt = record.updatedAt;
					}
					continue;
				}
				sessions.value.push({
					id: record.id,
					title: record.title,
					project: record.project,
					messages: record.messages,
					createdAt: record.createdAt,
					updatedAt: record.updatedAt
				});
			}
			syncProject();
			const current = activeSession.value;
			if (!current || current.messages.length === 0) {
				if (!pendingNewSession.value) return;
				const latest = projectSessions.value
					.slice()
					.sort((a, b) => b.updatedAt - a.updatedAt)[0];
				if (latest) {
					if (current && current.messages.length === 0) {
						sessions.value = sessions.value.filter(
							(session) => session.id !== current.id
						);
					}
					activeSessionId.value = latest.id;
				}
			}
		} catch {
			// 本地会话文件损坏不应阻断编辑器启动
		}
	}

	void hydrate();

	return {
		messages,
		sessions: projectSessions,
		activeSession,
		activeSessionId,
		status,
		errorKind,
		errorMessage,
		canRetry,
		contextFiles,
		addContextFiles,
		removeContextFile,
		clearContextFiles,
		send,
		stop,
		retry,
		apply,
		applyFiles,
		executeProject,
		acceptProjectWait,
		declineProjectWait,
		cancelProjectWait,
		rollbackInfo,
		rollbackFrom,
		clear,
		newSession,
		switchSession,
		prepareFreshSession,
		renameSession,
		deleteSession,
		syncProject
	};
});

export function getAssistantStore() {
	return useAssistantStore(pinia);
}
