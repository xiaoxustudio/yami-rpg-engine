<template>
	<div :class="['event-ai-message', message.role]" :id="'event-ai-message-' + message.id">
		<div class="event-ai-message-head">
			<span class="event-ai-avatar" :class="message.role">
				{{ message.role === 'assistant' ? 'AI' : 'U' }}
			</span>
			<span class="event-ai-role">
				{{
					message.role === 'assistant'
						? t('components.event-ai-role-assistant.content')
						: t('components.event-ai-role-user.content')
				}}
			</span>
			<span v-if="timeText" class="event-ai-time">{{ timeText }}</span>
			<button
				v-if="message.role === 'assistant' && message.content"
				class="event-ai-copy"
				type="button"
				@click="copyContent"
			>
				{{
					copied
						? t('components.event-ai-copied.content')
						: t('components.event-ai-copy.content')
				}}
			</button>
			<button
				v-else-if="message.role === 'user'"
				class="event-ai-rollback"
				type="button"
				:title="t('components.event-ai-rollback.content')"
				@click="emit('rollback')"
			>
				↶
			</button>
		</div>
		<div class="event-ai-body">
			<div v-if="message.role === 'user'" class="event-ai-text">
				<template v-for="(part, index) in userParts" :key="index">
					<span v-if="part.scope" class="event-ai-scope-token">{{ part.text }}</span>
					<template v-else>{{ part.text }}</template>
				</template>
			</div>
			<div v-else class="event-ai-markdown" @click="onContentClick" v-html="html"></div>
			<span v-if="message.status === 'streaming'" class="event-ai-pending">
				<span></span><span></span><span></span>
			</span>
		</div>
		<ProposalCard v-if="message.proposal" :proposal="message.proposal" @apply="emit('apply')" />
		<FileProposalCard
			v-if="message.fileProposal"
			:proposal="message.fileProposal"
			@apply="emit('apply-files')"
		/>
		<ProjectActionCard
			v-if="message.projectProposal"
			:proposal="message.projectProposal"
			:results="message.projectResults"
			:executed="message.projectExecuted"
			:wait="message.projectWait"
			:wait-state="message.projectWaitState"
			@execute="emit('execute-project')"
			@accept="emit('accept-wait')"
			@decline="emit('decline-wait')"
			@cancel="emit('cancel-wait')"
		/>
	</div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { renderMarkdown } from '@app/services/ai/markdown.ts';
import { SUPPORTED_SCOPES } from '@app/services/ai/scopes.ts';
import FileProposalCard from './FileProposalCard.vue';
import ProjectActionCard from './ProjectActionCard.vue';
import ProposalCard from './ProposalCard.vue';

interface Props {
	message: ChatMessage;
}

const props = defineProps<Props>();

const emit = defineEmits<{
	jump: [line: number];
	apply: [];
	'apply-files': [];
	'execute-project': [];
	'accept-wait': [];
	'decline-wait': [];
	'cancel-wait': [];
	rollback: [];
}>();

const { t } = useI18n();
const copied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | null = null;

const html = computed(() => renderMarkdown(props.message.content));

const timeText = computed(() => {
	const value = props.message.createdAt;
	if (!value) return '';
	const date = new Date(value);
	const pad = (part: number): string => String(part).padStart(2, '0');
	return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
});

async function copyContent(): Promise<void> {
	if (!props.message.content) return;
	const clipboard = navigator.clipboard;
	if (!clipboard) return;
	try {
		await clipboard.writeText(props.message.content);
		copied.value = true;
		if (copyTimer) clearTimeout(copyTimer);
		copyTimer = setTimeout(() => {
			copied.value = false;
			copyTimer = null;
		}, 1200);
	} catch {
		void 0;
	}
}

onUnmounted(() => {
	if (copyTimer) clearTimeout(copyTimer);
});

interface UserPart {
	text: string;
	scope?: string;
}

const userParts = computed<UserPart[]>(() => {
	const content = props.message.content;
	const names = SUPPORTED_SCOPES.map((scope) => scope.name)
		.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		.join('|');
	const pattern = new RegExp(`@(${names})`, 'g');
	const parts: UserPart[] = [];
	let last = 0;
	let match: RegExpExecArray | null;
	while ((match = pattern.exec(content)) !== null) {
		if (match.index > last) parts.push({ text: content.slice(last, match.index) });
		parts.push({ text: `@${match[1]}`, scope: match[1] });
		last = match.index + match[0].length;
	}
	if (last < content.length) parts.push({ text: content.slice(last) });
	return parts;
});

function onContentClick(event: MouseEvent): void {
	const target = event.target as HTMLElement | null;
	if (!target) return;
	const lineElement = target.closest('[data-line]') as HTMLElement | null;
	if (lineElement) {
		event.preventDefault();
		const line = Number(lineElement.dataset.line);
		if (Number.isInteger(line) && line > 0) emit('jump', line);
		return;
	}
	if (target.closest('a')) event.preventDefault();
}
</script>

<style lang="scss">
#event-ai-messages .event-ai-message {
	position: relative;
	display: block;
	max-width: 100%;
	padding: 7px 9px 8px;
	background-color: var(--tab-item-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 5px;
	color: var(--text-color);
	font-size: 12px;
	line-height: 18px;
	word-break: break-word;
}

#event-ai-messages .event-ai-message.assistant {
	border-left: 2px solid var(--text-color-active);
}

#event-ai-messages .event-ai-message.user {
	align-self: flex-end;
	max-width: 86%;
	margin-left: auto;
	background-color: var(--tab-item-background-selected);
	border-color: var(--tab-item-border);
}

#event-ai-messages .event-ai-message-head {
	display: flex;
	align-items: center;
	column-gap: 5px;
	margin-bottom: 4px;
}

#event-ai-messages .event-ai-avatar {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 18px;
	height: 18px;
	border-radius: 50%;
	background-color: var(--text-color-active);
	color: var(--window-background);
	font-size: 9px;
	font-weight: bold;
	line-height: 1;
}

#event-ai-messages .event-ai-avatar.user {
	background-color: var(--text-color-unit);
}

#event-ai-messages .event-ai-role {
	color: var(--text-color);
	font-size: 11px;
	font-weight: bold;
	line-height: 16px;
}

#event-ai-messages .event-ai-time {
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 14px;
}

#event-ai-messages .event-ai-copy {
	position: static;
	width: auto;
	height: 18px;
	margin-left: auto;
	padding: 0 5px;
	background: none;
	border: 1px solid transparent;
	border-radius: 2px;
	color: var(--text-color-unit);
	cursor: pointer;
	font-family: inherit;
	font-size: 10px;
	line-height: 16px;
}

#event-ai-messages .event-ai-copy:hover {
	background-color: var(--tab-item-background-hover);
	border-color: var(--tab-item-border);
	color: var(--text-color);
}

#event-ai-messages .event-ai-rollback {
	position: static;
	width: 18px;
	height: 18px;
	margin-left: auto;
	padding: 0;
	background: none;
	border: 1px solid transparent;
	border-radius: 2px;
	color: var(--text-color-unit);
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
	line-height: 16px;
}

#event-ai-messages .event-ai-rollback:hover {
	background-color: var(--tab-item-background-hover);
	border-color: var(--tab-item-border);
	color: var(--text-color-active);
}

#event-ai-messages .event-ai-body {
	display: block;
}

#event-ai-messages .event-ai-text {
	white-space: pre-wrap;
	word-break: break-word;
}

#event-ai-messages .event-ai-scope-token {
	display: inline-block;
	padding: 0 3px;
	border: var(--tab-item-border);
	border-radius: 3px;
	background-color: var(--tab-item-background-hover);
	color: var(--text-color-active);
	font-family: var(--font-family-mono);
	font-weight: bold;
	line-height: 15px;
	vertical-align: baseline;
}

#event-ai-messages .event-ai-markdown {
	display: block;
	white-space: normal;
}

#event-ai-messages .event-ai-markdown p {
	margin: 0 0 6px;
}

#event-ai-messages .event-ai-markdown p:last-child {
	margin-bottom: 0;
}

#event-ai-messages .event-ai-markdown ul,
#event-ai-messages .event-ai-markdown ol {
	margin: 0 0 6px;
	padding-left: 18px;
}

#event-ai-messages .event-ai-markdown li {
	margin: 0 0 2px;
}

#event-ai-messages .event-ai-markdown h1,
#event-ai-messages .event-ai-markdown h2,
#event-ai-messages .event-ai-markdown h3,
#event-ai-messages .event-ai-markdown h4,
#event-ai-messages .event-ai-markdown h5,
#event-ai-messages .event-ai-markdown h6 {
	margin: 6px 0 4px;
	font-size: 13px;
	font-weight: bold;
	line-height: 18px;
}

#event-ai-messages .event-ai-markdown code {
	padding: 0 3px;
	background-color: var(--input-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 2px;
	font-family: var(--font-family-mono);
	font-size: 11px;
}

#event-ai-messages .event-ai-markdown pre {
	margin: 0 0 6px;
	padding: 4px 6px;
	max-height: 220px;
	overflow: auto;
	background-color: var(--input-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 2px;
}

#event-ai-messages .event-ai-markdown pre code {
	padding: 0;
	background: none;
	border: none;
	white-space: pre;
}

#event-ai-messages .event-ai-markdown blockquote {
	margin: 0 0 6px;
	padding-left: 8px;
	border-left: 2px solid var(--fieldset-border);
	color: var(--text-color-unit);
}

#event-ai-messages .event-ai-markdown table {
	width: 100%;
	margin: 0 0 6px;
	border-collapse: collapse;
	font-size: 11px;
}

#event-ai-messages .event-ai-markdown th,
#event-ai-messages .event-ai-markdown td {
	padding: 2px 4px;
	border: 1px solid var(--fieldset-border);
	text-align: left;
}

#event-ai-messages .event-ai-markdown th {
	background-color: var(--input-background);
}

#event-ai-messages .event-ai-markdown hr {
	margin: 6px 0;
	border: none;
	border-top: 1px solid var(--fieldset-border);
}

#event-ai-messages .event-ai-markdown a {
	color: var(--text-color-active);
	text-decoration: underline;
}

#event-ai-messages .event-ai-line {
	position: static;
	display: inline;
	width: auto;
	height: auto;
	margin: 0;
	padding: 0 2px;
	background: none;
	border: none;
	color: var(--text-color-active);
	cursor: pointer;
	font-family: inherit;
	font-size: inherit;
	line-height: inherit;
	white-space: normal;
	vertical-align: baseline;
	text-decoration: underline;
}

#event-ai-messages .event-ai-pending {
	display: inline-flex;
	align-items: center;
	column-gap: 2px;
	margin-left: 2px;
	padding: 2px 0;
}

#event-ai-messages .event-ai-pending span {
	width: 3px;
	height: 3px;
	border-radius: 50%;
	background-color: var(--text-color-active);
	animation: event-ai-pending 900ms infinite ease-in-out;
}

#event-ai-messages .event-ai-pending span:nth-child(2) {
	animation-delay: 150ms;
}

#event-ai-messages .event-ai-pending span:nth-child(3) {
	animation-delay: 300ms;
}

@keyframes event-ai-pending {
	0%,
	80%,
	100% {
		opacity: 0.25;
		transform: translateY(0);
	}
	40% {
		opacity: 1;
		transform: translateY(-2px);
	}
}
</style>
