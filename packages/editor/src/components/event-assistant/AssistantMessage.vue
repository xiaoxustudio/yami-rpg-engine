<template>
	<div :class="['event-ai-message', message.role]" :id="'event-ai-message-' + message.id">
		<template v-for="(segment, index) in segments" :key="index">
			<button
				v-if="segment.line !== undefined"
				class="event-ai-line"
				type="button"
				@click="emit('jump', segment.line)"
			>
				{{ t('components.event-ai-line.content', { line: segment.line }) }}
			</button>
			<span v-else class="event-ai-text">{{ segment.text }}</span>
		</template>
		<span v-if="message.status === 'streaming'" class="event-ai-pending">…</span>
		<ProposalCard v-if="message.proposal" :proposal="message.proposal" @apply="emit('apply')" />
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ChatMessage } from '@app/services/ai/types.ts';
import ProposalCard from './ProposalCard.vue';

interface Props {
	message: ChatMessage;
}

interface Segment {
	text: string;
	line?: number;
}

const props = defineProps<Props>();

const emit = defineEmits<{
	jump: [line: number];
	apply: [];
}>();

const { t } = useI18n();

const LINE_RE = /\[\[line:(\d+)\]\]/g;

const segments = computed<Segment[]>(() => {
	const content = props.message.content;
	const result: Segment[] = [];
	let last = 0;
	for (const match of content.matchAll(LINE_RE)) {
		const index = match.index ?? 0;
		if (index > last) result.push({ text: content.slice(last, index) });
		result.push({ text: match[0], line: Number(match[1]) });
		last = index + match[0].length;
	}
	if (last < content.length) result.push({ text: content.slice(last) });
	return result;
});
</script>

<style>
#event-ai-messages .event-ai-message {
	display: block;
	white-space: pre-wrap;
	word-break: break-word;
	font-size: 12px;
	line-height: 18px;
	padding: 4px 6px;
	border-radius: 2px;
	background-color: var(--tab-item-background);
	color: var(--text-color);
}

#event-ai-messages .event-ai-message.user {
	background-color: var(--tab-item-background-selected);
}

#event-ai-messages .event-ai-line {
	display: inline;
	padding: 0 2px;
	background: none;
	border: none;
	color: var(--text-color-active);
	cursor: pointer;
	font-family: inherit;
	font-size: inherit;
	text-decoration: underline;
}

#event-ai-messages .event-ai-pending {
	color: var(--text-color-unit);
}
</style>
