import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { EventEditor } from '@app/commands/event-editor.ts';
import { applyProposal } from '@app/services/ai/apply.ts';
import { startChat, type ChatSession } from '@app/services/ai/client.ts';
import { getAiConfig, isAiConfigured } from '@app/services/ai/config.ts';
import {
	buildScriptSnapshot,
	countVisibleLines,
	getActiveEventItem
} from '@app/services/ai/context.ts';
import { buildMessages } from '@app/services/ai/prompt.ts';
import { parseProposal } from '@app/services/ai/proposal.ts';
import { actorNames, buildProjectIndex, findActorDetail } from '@app/services/ai/project.ts';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { pinia } from './pinia';

const MAX_MESSAGES = 40;

export type AssistantErrorKind = '' | 'no-event' | 'not-configured' | 'failed';

let messageSeed = 0;

const nextId = (): string => `ai-msg-${Date.now()}-${++messageSeed}`;

export const useAssistantStore = defineStore('assistant', () => {
	const messages = ref<ChatMessage[]>([]);
	const status = ref<'idle' | 'streaming'>('idle');
	const errorKind = ref<AssistantErrorKind>('');
	const errorMessage = ref('');
	const session = shallowRef<ChatSession | null>(null);

	const active = (): ChatMessage | null => {
		const last = messages.value[messages.value.length - 1];
		return last?.role === 'assistant' && last.status === 'streaming' ? last : null;
	};

	function finish(statusValue: ChatMessage['status']): void {
		const message = active();
		if (message) message.status = statusValue;
		session.value = null;
		status.value = 'idle';
	}

	function send(text: string): void {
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
		errorKind.value = '';
		errorMessage.value = '';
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
		const history = messages.value
			.filter((message) => message.status !== 'error' && message.content)
			.map((message) => ({ role: message.role, content: message.content }));
		messages.value.push({ id: nextId(), role: 'user', content, status: 'done' });
		messages.value.push({
			id: nextId(),
			role: 'assistant',
			content: '',
			status: 'streaming'
		});
		if (messages.value.length > MAX_MESSAGES) {
			messages.value.splice(0, messages.value.length - MAX_MESSAGES);
		}
		const assistant = messages.value[messages.value.length - 1];
		status.value = 'streaming';
		session.value = startChat(
			config,
			buildMessages({
				snapshot,
				index,
				actorDetails: details,
				history,
				text: content,
				includeEventContext,
				systemPromptExtra: config.systemPromptExtra
			}),
			{
				onDelta: (delta) => {
					assistant.content += delta;
				},
				onDone: (payload) => {
					if (payload.aborted) {
						finish('stopped');
						return;
					}
					const result = parseProposal(assistant.content, snapshot);
					assistant.content = result.body;
					if (result.proposal) assistant.proposal = result.proposal;
					if (result.errors.length > 0) {
						assistant.status = 'error';
						errorKind.value = 'failed';
						errorMessage.value = result.errors.join('；');
						session.value = null;
						status.value = 'idle';
						return;
					}
					finish('done');
				},
				onError: (failure) => {
					assistant.status = 'error';
					if (!assistant.content) assistant.content = failure.message;
					errorKind.value = 'failed';
					errorMessage.value = failure.message;
					session.value = null;
					status.value = 'idle';
				}
			}
		);
	}

	function stop(): void {
		if (!session.value) return;
		session.value.abort();
		finish('stopped');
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
			errorKind.value = outcome.code === 'conflict' ? 'failed' : errorKind.value;
			errorMessage.value = outcome.message;
			return { ok: false, message: outcome.message };
		}
		message.proposal = undefined;
		return { ok: true };
	}

	function clear(): void {
		stop();
		messages.value = [];
		errorKind.value = '';
		errorMessage.value = '';
	}

	return {
		messages,
		status,
		errorKind,
		errorMessage,
		send,
		stop,
		apply,
		clear
	};
});

export function getAssistantStore() {
	return useAssistantStore(pinia);
}
