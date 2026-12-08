<template>
	<div id="event-sidebar-ai">
		<div id="event-ai-context">
			<span class="text">{{ contextText }}</span>
		</div>
		<div id="event-ai-messages" ref="messagesEl">
			<div v-if="!store.messages.length" id="event-ai-empty">
				<span class="text">{{ emptyText }}</span>
			</div>
			<AssistantMessage
				v-for="message in store.messages"
				:key="message.id"
				:message="message"
				@jump="onJump"
				@apply="onApply(message)"
			/>
		</div>
		<div id="event-ai-composer">
			<div v-if="errorText" id="event-ai-error">
				<span class="text">{{ errorText }}</span>
				<button
					v-if="store.errorKind === 'not-configured' || store.errorKind === 'failed'"
					id="event-ai-open-settings"
					type="button"
					@click="openSettings"
				>
					{{ t('components.event-ai-open-settings.content') }}
				</button>
			</div>
			<textarea
				id="event-ai-input"
				v-model="draft"
				:placeholder="t('components.event-ai-input.placeholder')"
				@keydown.enter.exact.prevent="onSend"
			></textarea>
			<div id="event-ai-actions">
				<button
					id="event-ai-config-open"
					type="button"
					:title="t('components.event-ai-config-title.content')"
					@click="configOpen = !configOpen"
				>
					⚙
				</button>
				<button
					v-if="store.status === 'streaming'"
					id="event-ai-stop"
					type="button"
					@click="store.stop()"
				>
					{{ t('components.event-ai-stop.content') }}
				</button>
				<button id="event-ai-send" type="button" :disabled="!canSend" @click="onSend">
					{{ t('components.event-ai-send.content') }}
				</button>
			</div>
		</div>
		<AssistantConfig v-if="configOpen" @close="configOpen = false" />
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { EventEditor } from '@app/commands/event-editor.ts';
import { countVisibleLines, getActiveEventItem } from '@app/services/ai/context.ts';
import { openAiSettings } from '@app/services/ai/settings.ts';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { getAssistantStore } from '@app/stores/assistant';
import AssistantConfig from './AssistantConfig.vue';
import AssistantMessage from './AssistantMessage.vue';

interface Props {
	active?: boolean;
	contextVersion?: number;
}

const props = withDefaults(defineProps<Props>(), { active: false, contextVersion: 0 });

const { t } = useI18n();
const store = getAssistantStore();
const draft = ref('');
const configOpen = ref(false);
const messagesEl = ref<HTMLElement | null>(null);
const hasEvent = ref(false);
const eventName = ref('');
const lineCount = ref(0);

function refresh(): void {
	const item = getActiveEventItem();
	hasEvent.value = item !== null;
	eventName.value = item ? item.name.replace(/\*$/, '') : '';
	lineCount.value = countVisibleLines();
}

const contextText = computed(() => {
	if (!hasEvent.value) return t('components.event-ai-no-event.content');
	return `${eventName.value} · ${lineCount.value}`;
});

const emptyText = computed(() => {
	if (!hasEvent.value) return t('components.event-ai-no-event.content');
	return t('components.event-ai-empty.content');
});

const errorText = computed(() => {
	if (store.errorKind === 'no-event') return t('components.event-ai-no-event.content');
	if (store.errorKind === 'not-configured') {
		return t('components.event-ai-not-configured.content');
	}
	return store.errorMessage;
});

const canSend = computed(() => draft.value.trim().length > 0 && store.status !== 'streaming');

function scrollToBottom(): void {
	const element = messagesEl.value;
	if (element) element.scrollTop = element.scrollHeight;
}

function onSend(): void {
	if (!canSend.value) return;
	const text = draft.value;
	draft.value = '';
	store.send(text);
	void nextTick(scrollToBottom);
}

function onJump(line: number): void {
	const list = EventEditor.commandList as unknown as
		| {
				select?: (start: number, end?: number) => void;
				scrollToRow?: (index: number, position?: string) => void;
		  }
		| null
		| undefined;
	if (!list) return;
	const index = Math.max(0, line - 1);
	list.select?.(index, index);
	list.scrollToRow?.(index, 'middle');
}

function onApply(message: ChatMessage): void {
	store.apply(message);
}

function openSettings(): void {
	configOpen.value = false;
	openAiSettings();
}

watch(
	() => props.contextVersion,
	() => refresh()
);

watch(
	() => props.active,
	(value) => {
		if (value) refresh();
	}
);

watch(
	() =>
		store.messages.length +
		':' +
		(store.messages[store.messages.length - 1]?.content.length ?? 0),
	() => void nextTick(scrollToBottom)
);

onMounted(refresh);
</script>

<style>
#event-sidebar-ai {
	position: absolute;
	top: 34px;
	left: 8px;
	right: 8px;
	bottom: 12px;
	display: flex;
	flex-direction: column;
	row-gap: 4px;
}

#event-ai-context {
	flex: 0 0 auto;
	height: 18px;
	line-height: 18px;
	font-size: 12px;
	color: var(--text-color-unit);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

#event-ai-messages {
	flex: 1 1 auto;
	min-height: 0;
	overflow-y: auto;
	overflow-x: hidden;
	display: flex;
	flex-direction: column;
	row-gap: 6px;
	padding-right: 4px;
}

#event-ai-empty {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 100%;
	padding: 0 12px;
	text-align: center;
	color: var(--text-color-unit);
	font-size: 12px;
	line-height: 18px;
}

#event-ai-composer {
	flex: 0 0 auto;
	display: flex;
	flex-direction: column;
	row-gap: 4px;
}

#event-ai-error {
	color: var(--command-color-invalid-wave);
	font-size: 12px;
	line-height: 16px;
	max-height: 64px;
	overflow-y: auto;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	column-gap: 6px;
}

#event-ai-open-settings {
	position: static;
	width: auto;
	height: 20px;
	padding: 0 8px;
	background-color: var(--tab-item-background);
	color: var(--text-color);
	border: var(--tab-item-border);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
}

#event-ai-open-settings:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-input {
	width: 100%;
	height: 56px;
	resize: none;
	box-sizing: border-box;
	padding: 4px 6px;
	background-color: var(--input-background);
	color: var(--text-color);
	border: var(--fieldset-border);
	border-radius: 2px;
	font-family: inherit;
	font-size: 12px;
	line-height: 16px;
}

#event-ai-actions {
	display: flex;
	justify-content: flex-end;
	column-gap: 4px;
}

#event-ai-send,
#event-ai-stop,
#event-ai-config-open {
	position: static;
	width: auto;
	min-width: 44px;
	height: 22px;
	padding: 0 8px;
	background-color: var(--tab-item-background);
	color: var(--text-color);
	border: var(--tab-item-border);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
}

#event-ai-send:hover:not(:disabled),
#event-ai-stop:hover,
#event-ai-config-open:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-send:disabled {
	opacity: 0.5;
	cursor: default;
}

#event-ai-config-open {
	min-width: 22px;
	margin-right: auto;
	padding: 0;
}
</style>
