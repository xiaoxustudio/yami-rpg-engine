<template>
	<div id="ai-assistant-panel">
		<div id="event-ai-context">
			<span class="text">{{ contextText }}</span>
		</div>
		<div id="event-ai-sessions">
			<button
				id="event-ai-session-current"
				type="button"
				@click="sessionListOpen = !sessionListOpen"
			>
				<span class="event-ai-session-title">{{ sessionTitle }}</span>
			</button>
			<button
				id="event-ai-session-new"
				type="button"
				:title="t('components.event-ai-session-new.content')"
				@click="onNewSession"
			>
				＋
			</button>
			<button
				id="event-ai-session-clear"
				type="button"
				:title="t('components.event-ai-session-clear.content')"
				@click="onClearSession"
			>
				⌫
			</button>
			<div v-if="sessionListOpen" id="event-ai-session-list">
				<div id="event-ai-session-list-title">
					{{ t('components.event-ai-session-list-title.content') }}
				</div>
				<div
					v-for="session in sortedSessions"
					:key="session.id"
					class="event-ai-session-row"
					:class="{ active: session.id === store.activeSessionId }"
				>
					<template v-if="renamingId === session.id">
						<input
							:ref="setRenameInput"
							v-model="renameTitle"
							class="event-ai-session-rename"
							@keydown.enter.prevent="onCommitRename"
							@keydown.esc.prevent="onCancelRename"
							@blur="onCommitRename"
						/>
					</template>
					<button
						v-else
						class="event-ai-session-item"
						:class="{ active: session.id === store.activeSessionId }"
						type="button"
						@click="onSwitchSession(session.id)"
					>
						<span class="event-ai-session-item-title">
							{{ session.title || t('components.event-ai-session-untitled.content') }}
						</span>
						<span class="event-ai-session-item-meta">
							{{ formatSessionTime(session.updatedAt) }} ·
							{{ session.messages.length }}
						</span>
					</button>
					<span class="event-ai-session-actions">
						<template v-if="confirmDeleteId === session.id">
							<button
								class="event-ai-session-delete-confirm"
								type="button"
								@click.stop="onConfirmDelete(session.id)"
							>
								{{ t('components.event-ai-session-delete-confirm.content') }}
							</button>
							<button type="button" @click.stop="onCancelDelete">
								{{ t('components.event-ai-session-delete-cancel.content') }}
							</button>
						</template>
						<template v-else>
							<button
								type="button"
								:title="t('components.event-ai-session-rename.content')"
								@click.stop="onStartRename(session)"
							>
								✎
							</button>
							<button
								type="button"
								:title="t('components.event-ai-session-delete.content')"
								@click.stop="onRequestDelete(session.id)"
							>
								🗑
							</button>
						</template>
					</span>
				</div>
			</div>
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
				@apply-files="onApplyFiles(message)"
				@execute-project="onExecuteProject(message)"
				@accept-wait="onAcceptProjectWait(message)"
				@decline-wait="onDeclineProjectWait(message)"
				@cancel-wait="onCancelProjectWait(message)"
			/>
		</div>
		<div id="event-ai-composer">
			<div v-if="mentionOpen" id="event-ai-mentions">
				<button
					v-for="(scope, index) in filteredScopes"
					:key="scope.name"
					class="event-ai-mention-item"
					:class="{ active: index === mentionIndex }"
					type="button"
					@mousedown.prevent="selectScope(scope)"
				>
					<span class="event-ai-mention-token">@{{ scope.name }}</span>
					<span class="event-ai-mention-desc">{{ scopeDescription(scope.name) }}</span>
				</button>
			</div>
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
				<button
					v-if="store.errorKind === 'failed' && store.canRetry"
					id="event-ai-retry"
					type="button"
					@click="store.retry()"
				>
					{{ t('components.event-ai-retry.content') }}
				</button>
			</div>
			<textarea
				id="event-ai-input"
				ref="composerEl"
				v-model="draft"
				:placeholder="t('components.event-ai-input.placeholder')"
				@input="onComposerInput"
				@keydown="onComposerKeydown"
			></textarea>
			<div v-if="guidEntities.length > 0" id="event-ai-guid-list">
				<div id="event-ai-guid-title">
					{{ t('components.event-ai-guid-title.content') }}
				</div>
				<div
					v-for="entity in guidEntities"
					:key="entity.id"
					class="event-ai-guid-item"
					:title="guidTitle(entity)"
				>
					<span class="event-ai-guid-kind">{{ guidKindLabel(entity.kind) }}</span>
					<span class="event-ai-guid-name">{{ entity.name || entity.id }}</span>
					<span class="event-ai-guid-path">
						{{ entity.path.join(' / ') || entity.filePath }}
					</span>
					<span v-if="entity.commandId" class="event-ai-guid-command">
						{{ entity.commandId }}
					</span>
				</div>
			</div>
			<div id="event-ai-actions">
				<button
					id="event-ai-auto-apply"
					type="button"
					:class="{ active: autoApply }"
					:title="t('components.event-ai-auto-apply.tip')"
					@click="toggleAutoApply"
				>
					{{ t('components.event-ai-auto-apply.content') }}
				</button>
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
import { countVisibleLines, getOpenEventItem, getProjectName } from '@app/services/ai/context.ts';
import { getAiConfig, saveAiConfig } from '@app/services/ai/config.ts';
import { openAiSettings } from '@app/services/ai/settings.ts';
import { extractGuids, resolveGuids, type GuidEntity } from '@app/services/ai/guid-index.ts';
import { SUPPORTED_SCOPES } from '@app/services/ai/scopes.ts';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { getAssistantStore } from '@app/stores/assistant';
import { Window } from '@app/tools/window-object.ts';
import AssistantConfig from './AssistantConfig.vue';
import AssistantMessage from './AssistantMessage.vue';

const { t } = useI18n();
const store = getAssistantStore();
const draft = ref('');
const configOpen = ref(false);
const sessionListOpen = ref(false);
const composerEl = ref<HTMLTextAreaElement | null>(null);
const mentionOpen = ref(false);
const mentionQuery = ref('');
const mentionIndex = ref(0);
const mentionStart = ref(0);
const autoApply = ref(getAiConfig().autoApply);
const guidEntities = computed(() => resolveGuids(extractGuids(draft.value)).slice(0, 5));
const messagesEl = ref<HTMLElement | null>(null);
const hasEvent = ref(false);
const eventName = ref('');
const projectName = ref('');
const lineCount = ref(0);

const sessionTitle = computed(
	() => store.activeSession?.title || t('components.event-ai-session-untitled.content')
);

const sortedSessions = computed(() =>
	store.sessions.slice().sort((a, b) => b.updatedAt - a.updatedAt)
);

const renamingId = ref('');
const renameTitle = ref('');
const renameInput = ref<HTMLInputElement | null>(null);

function setRenameInput(target: unknown): void {
	renameInput.value = target instanceof HTMLInputElement ? target : null;
}
const confirmDeleteId = ref('');

function formatSessionTime(value: number): string {
	if (!value) return '';
	const date = new Date(value);
	const pad = (part: number): string => String(part).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function onStartRename(session: { id: string; title: string }): void {
	renamingId.value = session.id;
	renameTitle.value = session.title || t('components.event-ai-session-untitled.content');
	confirmDeleteId.value = '';
	void nextTick(() => {
		renameInput.value?.focus();
		renameInput.value?.select();
	});
}

function onCommitRename(): void {
	const id = renamingId.value;
	if (!id) return;
	const title = renameTitle.value.trim();
	if (title) store.renameSession(id, title);
	renamingId.value = '';
	renameTitle.value = '';
}

function onCancelRename(): void {
	renamingId.value = '';
	renameTitle.value = '';
}

function onRequestDelete(id: string): void {
	confirmDeleteId.value = id;
	renamingId.value = '';
}

function onConfirmDelete(id: string): void {
	store.deleteSession(id);
	confirmDeleteId.value = '';
}

function onCancelDelete(): void {
	confirmDeleteId.value = '';
}

function refresh(): void {
	store.syncProject();
	autoApply.value = getAiConfig().autoApply;
	const item = getOpenEventItem();
	hasEvent.value = item !== null;
	eventName.value = item ? item.name.replace(/\*$/, '') : '';
	projectName.value = getProjectName();
	lineCount.value = countVisibleLines();
}

function focusComposer(): void {
	void nextTick(() => {
		composerEl.value?.focus();
		scrollToBottom();
	});
}

defineExpose({ refresh, focusComposer });

function onNewSession(): void {
	store.newSession();
	sessionListOpen.value = false;
	void nextTick(scrollToBottom);
}

function onSwitchSession(id: string): void {
	store.switchSession(id);
	sessionListOpen.value = false;
	void nextTick(scrollToBottom);
}

function onClearSession(): void {
	store.clear();
	void nextTick(scrollToBottom);
}

const contextText = computed(() => {
	if (!hasEvent.value) {
		return projectName.value
			? `${projectName.value} · ${t('components.event-ai-no-event.content')}`
			: t('components.event-ai-no-event.content');
	}
	return `${eventName.value} · ${lineCount.value}`;
});

const emptyText = computed(() => {
	if (!hasEvent.value) return t('components.event-ai-empty-project.content');
	return t('components.event-ai-empty.content');
});

const errorText = computed(() => {
	if (store.errorKind === 'not-configured') {
		return t('components.event-ai-not-configured.content');
	}
	return store.errorMessage;
});

const canSend = computed(() => draft.value.trim().length > 0 && store.status !== 'streaming');

const filteredScopes = computed(() =>
	SUPPORTED_SCOPES.filter((scope) => scope.name.includes(mentionQuery.value))
);

const SCOPE_DESC_KEYS: Record<string, string> = {
	当前事件: 'components.event-ai-scope-event.desc',
	当前选择指令: 'components.event-ai-scope-selected.desc',
	当前检查器对象: 'components.event-ai-scope-inspector.desc',
	当前打开标签页: 'components.event-ai-scope-tab.desc'
};

const GUID_KIND_KEYS: Record<string, string> = {
	'ui-element': 'components.event-ai-guid-kind-ui-element.content',
	'scene-object': 'components.event-ai-guid-kind-scene-object.content',
	file: 'components.event-ai-guid-kind-file.content',
	actor: 'components.event-ai-guid-kind-actor.content',
	skill: 'components.event-ai-guid-kind-skill.content',
	trigger: 'components.event-ai-guid-kind-trigger.content',
	item: 'components.event-ai-guid-kind-item.content',
	equipment: 'components.event-ai-guid-kind-equipment.content',
	state: 'components.event-ai-guid-kind-state.content',
	event: 'components.event-ai-guid-kind-event.content',
	script: 'components.event-ai-guid-kind-script.content',
	scene: 'components.event-ai-guid-kind-scene.content',
	ui: 'components.event-ai-guid-kind-ui.content',
	animation: 'components.event-ai-guid-kind-animation.content',
	particle: 'components.event-ai-guid-kind-particle.content',
	tileset: 'components.event-ai-guid-kind-tileset.content',
	unknown: 'components.event-ai-guid-kind-unknown.content'
};

const guidKindLabel = (kind: string): string =>
	t(GUID_KIND_KEYS[kind] ?? 'components.event-ai-guid-kind-unknown.content');

const guidTitle = (entity: GuidEntity): string => {
	const parts = [entity.id];
	if (!entity.found) {
		parts.push(guidKindLabel('unknown'));
		return parts.join(' · ');
	}
	parts.push(guidKindLabel(entity.kind));
	if (entity.className) parts.push(entity.className);
	if (entity.name) parts.push(entity.name);
	if (entity.filePath) parts.push(entity.filePath);
	if (entity.path.length > 0) parts.push(entity.path.join(' / '));
	if (entity.commandId) parts.push(entity.commandId);
	return parts.join(' · ');
};

const scopeDescription = (name: string): string =>
	t(SCOPE_DESC_KEYS[name] ?? 'components.event-ai-scope-event.desc');

const closeMention = (): void => {
	mentionOpen.value = false;
	mentionQuery.value = '';
	mentionIndex.value = 0;
};

const onComposerInput = (): void => {
	const el = composerEl.value;
	if (!el) return;
	const value = el.value;
	const caret = el.selectionStart ?? value.length;
	const before = value.slice(0, caret);
	const at = before.lastIndexOf('@');
	if (at === -1) return closeMention();
	const query = before.slice(at + 1);
	if (query.includes('@') || /\s/.test(query)) return closeMention();
	const charBefore = at > 0 ? before[at - 1] : '';
	if (charBefore && !/\s/.test(charBefore)) return closeMention();
	mentionStart.value = at;
	mentionQuery.value = query;
	mentionIndex.value = 0;
	mentionOpen.value = filteredScopes.value.length > 0;
};

const selectScope = (scope: { name: string }): void => {
	const el = composerEl.value;
	if (!el) return;
	const value = el.value;
	const caret = el.selectionStart ?? value.length;
	const head = value.slice(0, mentionStart.value);
	const tail = value.slice(caret);
	draft.value = `${head}@${scope.name} ${tail}`;
	closeMention();
	void nextTick(() => {
		const position = head.length + scope.name.length + 2;
		el.focus();
		el.setSelectionRange(position, position);
	});
};

const onComposerKeydown = (event: KeyboardEvent): void => {
	if (mentionOpen.value) {
		const list = filteredScopes.value;
		if (list.length > 0) {
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				mentionIndex.value = (mentionIndex.value + 1) % list.length;
				return;
			}
			if (event.key === 'ArrowUp') {
				event.preventDefault();
				mentionIndex.value = (mentionIndex.value - 1 + list.length) % list.length;
				return;
			}
			if (event.key === 'Enter' || event.key === 'Tab') {
				event.preventDefault();
				const scope = list[mentionIndex.value];
				if (scope) selectScope(scope);
				return;
			}
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			closeMention();
			return;
		}
	}
	if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
		event.preventDefault();
		event.stopPropagation();
		onSend();
	}
};

function scrollToBottom(): void {
	const element = messagesEl.value;
	if (element) element.scrollTop = element.scrollHeight;
}

function onSend(): void {
	if (!canSend.value) return;
	closeMention();
	const text = draft.value;
	draft.value = '';
	store.send(text);
	void nextTick(scrollToBottom);
}

function toggleAutoApply(): void {
	autoApply.value = !autoApply.value;
	saveAiConfig({ autoApply: autoApply.value });
}

function onJump(line: number): void {
	if (Window.isWindowOpen?.('event')) Window.open!('event');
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

function onApplyFiles(message: ChatMessage): void {
	store.applyFiles(message);
}

function onExecuteProject(message: ChatMessage): void {
	void store.executeProject(message);
}

function onAcceptProjectWait(message: ChatMessage): void {
	void store.acceptProjectWait(message);
}

function onDeclineProjectWait(message: ChatMessage): void {
	store.declineProjectWait(message);
}

function onCancelProjectWait(message: ChatMessage): void {
	store.cancelProjectWait(message);
}

function openSettings(): void {
	configOpen.value = false;
	openAiSettings();
}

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
#ai-assistant-panel {
	position: absolute;
	top: 2px;
	left: 8px;
	right: 8px;
	bottom: 8px;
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

#event-ai-sessions {
	flex: 0 0 auto;
	position: relative;
	display: flex;
	column-gap: 4px;
	height: 20px;
}

#event-ai-session-current {
	position: static;
	flex: 1 1 auto;
	min-width: 0;
	width: auto;
	height: 20px;
	padding: 0 4px;
	background-color: var(--tab-item-background);
	color: var(--text-color);
	border: var(--tab-item-border);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
	text-align: left;
	overflow: hidden;
}

#event-ai-session-current:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-session-current .event-ai-session-title {
	display: block;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-session-new,
#event-ai-session-clear {
	position: static;
	width: 20px;
	height: 20px;
	padding: 0;
	background-color: var(--tab-item-background);
	color: var(--text-color);
	border: var(--tab-item-border);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
	line-height: 18px;
}

#event-ai-session-new:hover,
#event-ai-session-clear:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-session-list {
	position: absolute;
	top: 22px;
	left: 0;
	right: 0;
	z-index: 4;
	max-height: 180px;
	overflow-y: auto;
	padding: 2px;
	background-color: var(--window-background);
	border: var(--fieldset-border);
	border-radius: 2px;
}

#event-ai-session-list-title {
	padding: 2px 4px;
	font-size: 11px;
	line-height: 16px;
	color: var(--text-color-unit);
}

#event-ai-session-list .event-ai-session-row {
	display: flex;
	align-items: center;
	column-gap: 2px;
	border-radius: 2px;
}

#event-ai-session-list .event-ai-session-row.active {
	background-color: var(--tab-item-background-selected);
}

#event-ai-session-list .event-ai-session-item {
	position: static;
	display: flex;
	flex: 1 1 auto;
	flex-direction: column;
	align-items: flex-start;
	min-width: 0;
	height: 30px;
	padding: 1px 4px;
	background: none;
	border: none;
	border-radius: 2px;
	color: var(--text-color);
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
	text-align: left;
}

#event-ai-session-list .event-ai-session-item:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-session-list .event-ai-session-item-title {
	max-width: 100%;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-session-list .event-ai-session-item-meta {
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 13px;
}

#event-ai-session-list .event-ai-session-actions {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
	column-gap: 1px;
}

#event-ai-session-list .event-ai-session-actions button {
	position: static;
	width: auto;
	min-width: 18px;
	height: 20px;
	padding: 0 2px;
	background: none;
	border: none;
	border-radius: 2px;
	color: var(--text-color-unit);
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
}

#event-ai-session-list .event-ai-session-actions button:hover {
	background-color: var(--tab-item-background-hover);
	color: var(--text-color);
}

#event-ai-session-list .event-ai-session-delete-confirm {
	color: var(--command-color-invalid-wave);
}

#event-ai-session-list .event-ai-session-rename {
	flex: 1 1 auto;
	min-width: 0;
	height: 24px;
	padding: 0 4px;
	background-color: var(--input-background);
	border: var(--tab-item-border);
	border-radius: 2px;
	color: var(--text-color);
	font-family: inherit;
	font-size: 11px;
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
	position: relative;
	flex: 0 0 auto;
	display: flex;
	flex-direction: column;
	row-gap: 4px;
}

#event-ai-mentions {
	position: absolute;
	left: 0;
	right: 0;
	bottom: 100%;
	z-index: 5;
	max-height: 150px;
	overflow-y: auto;
	margin-bottom: 4px;
	padding: 2px;
	background-color: var(--window-background);
	border: var(--fieldset-border);
	border-radius: 2px;
}

#event-ai-mentions .event-ai-mention-item {
	position: static;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	width: 100%;
	height: auto;
	min-height: 28px;
	margin: 0;
	padding: 2px 4px;
	background: none;
	border: none;
	border-radius: 2px;
	color: var(--text-color);
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
	line-height: 16px;
	text-align: left;
	white-space: normal;
}

#event-ai-mentions .event-ai-mention-item:hover,
#event-ai-mentions .event-ai-mention-item.active {
	background-color: var(--tab-item-background-selected);
}

#event-ai-mentions .event-ai-mention-token {
	font-family: var(--font-family-mono);
	color: var(--text-color-active);
}

#event-ai-mentions .event-ai-mention-desc {
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 15px;
}

#event-ai-guid-list {
	display: flex;
	flex-direction: column;
	row-gap: 2px;
	max-height: 78px;
	overflow-y: auto;
	padding: 2px 4px;
	background-color: var(--input-background);
	border: var(--tab-item-border);
	border-radius: 2px;
}

#event-ai-guid-title {
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 13px;
}

#event-ai-guid-list .event-ai-guid-item {
	display: flex;
	flex-wrap: wrap;
	column-gap: 4px;
	color: var(--text-color);
	font-size: 11px;
	line-height: 14px;
}

#event-ai-guid-list .event-ai-guid-kind {
	color: var(--text-color-active);
	font-weight: bold;
}

#event-ai-guid-list .event-ai-guid-path {
	overflow: hidden;
	max-width: 100%;
	color: var(--text-color-unit);
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-guid-list .event-ai-guid-command {
	color: var(--text-color-unit);
	font-family: var(--font-family-mono);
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

#event-ai-open-settings,
#event-ai-retry {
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

#event-ai-open-settings:hover,
#event-ai-retry:hover {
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
#event-ai-config-open,
#event-ai-auto-apply {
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
#event-ai-config-open:hover,
#event-ai-auto-apply:hover {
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

#event-ai-auto-apply {
	min-width: 34px;
	padding: 0 4px;
	font-size: 11px;
	opacity: 0.75;
}

#event-ai-auto-apply.active {
	background-color: var(--tab-item-background-selected);
	color: var(--toolbar-item-color-highlight);
	opacity: 1;
}
</style>
