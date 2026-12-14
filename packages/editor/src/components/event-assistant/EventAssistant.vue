<template>
	<div
		id="ai-assistant-panel"
		ref="panelRoot"
		@dragenter="onDragEnter"
		@dragover="onDragOver"
		@dragleave="onDragLeave"
		@drop="onDrop"
	>
		<div v-if="dragActive" id="event-ai-drop-overlay">
			<div class="event-ai-drop-icon">＋</div>
			<div class="event-ai-drop-title">
				{{ t('components.event-ai-drop-title.content') }}
			</div>
			<div class="event-ai-drop-hint">
				{{ t('components.event-ai-drop-hint.content') }}
			</div>
		</div>
		<button
			id="event-ai-context"
			type="button"
			:title="scopeHint"
			@click="contextExpanded = !contextExpanded"
		>
			<span class="event-ai-scope-mode" :class="{ project: !hasEvent }">
				{{
					hasEvent
						? t('components.event-ai-scope-mode-event.content')
						: t('components.event-ai-scope-mode-project.content')
				}}
			</span>
			<span class="event-ai-scope-name">
				{{
					hasEvent
						? eventName
						: projectLabel || t('components.event-ai-untitled-project.content')
				}}
			</span>
			<span v-if="hasEvent" class="event-ai-scope-lines">{{ scopeLinesText }}</span>
			<span class="event-ai-context-meta">
				<span class="event-ai-context-coverage">{{ scopeCoverageText }}</span>
				<span
					>{{ t('components.event-ai-scope-index-label.content') }}
					{{ contextFiles.length }}</span
				>
			</span>
			<span class="event-ai-context-chevron">{{ contextExpanded ? '▾' : '▸' }}</span>
		</button>
		<div v-if="contextExpanded" id="event-ai-context-detail">
			<div class="event-ai-scope-chips">
				<span
					v-for="scope in scopeStatuses"
					:key="scope.name"
					class="event-ai-scope-chip"
					:class="{ active: scope.active }"
					:title="scopeDescription(scope.name)"
				>
					<span class="event-ai-scope-dot"></span>
					@{{ scope.name }}
				</span>
				<span class="event-ai-scope-chip index">
					<span class="event-ai-scope-dot"></span>
					{{ t('components.event-ai-scope-index-label.content') }}
					{{ contextFiles.length }}
				</span>
			</div>
			<div class="event-ai-scope-note">{{ scopeHint }}</div>
			<section id="event-ai-index" :class="{ collapsed: !contextIndexOpen }">
				<button
					id="event-ai-index-toggle"
					type="button"
					@click="contextIndexOpen = !contextIndexOpen"
				>
					<span class="event-ai-index-title">
						{{ t('components.event-ai-index-title.content') }}
					</span>
					<span class="event-ai-index-count">{{ contextFiles.length }}</span>
					<span class="event-ai-index-auto">{{ autoIndexText }}</span>
					<span class="event-ai-index-chevron">{{ contextIndexOpen ? '−' : '＋' }}</span>
				</button>
				<div v-if="contextIndexOpen" id="event-ai-index-body">
					<div v-if="contextFiles.length === 0" id="event-ai-index-empty">
						{{ t('components.event-ai-index-empty.content') }}
					</div>
					<div v-else id="event-ai-index-rows">
						<div
							v-for="file in contextFiles"
							:key="contextKeyOf(file)"
							class="event-ai-index-row"
							:class="{ expanded: expandedContextPath === contextKeyOf(file) }"
							:title="file.path"
							@click="toggleContextFile(contextKeyOf(file))"
						>
							<span class="event-ai-index-kind">{{
								guidKindLabel(file.kind || 'file')
							}}</span>
							<span class="event-ai-index-name">{{
								file.name || file.id || file.path
							}}</span>
							<span class="event-ai-index-path">{{ file.path }}</span>
							<button
								class="event-ai-index-remove"
								type="button"
								:title="t('components.event-ai-index-remove.content')"
								@click.stop="onRemoveContextFile(contextKeyOf(file))"
							>
								×
							</button>
							<div
								v-if="expandedContextPath === contextKeyOf(file)"
								class="event-ai-index-summary"
							>
								{{
									file.summary ||
									t('components.event-ai-index-summary-empty.content')
								}}
							</div>
						</div>
					</div>
					<div v-if="contextFiles.length > 0" class="event-ai-index-footer">
						<button type="button" @click="onClearContextFiles">
							{{ t('components.event-ai-index-clear.content') }}
						</button>
					</div>
				</div>
			</section>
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
				<div class="event-ai-empty-icon">✦</div>
				<div class="event-ai-empty-title">
					{{ t('components.event-ai-empty-title.content') }}
				</div>
				<span class="text">{{ emptyText }}</span>
				<div class="event-ai-empty-hints">
					{{ t('components.event-ai-empty-hint.content') }}
				</div>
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
				@rollback="onRollbackMessage(message)"
			/>
		</div>
		<div v-if="rollbackNotice" id="event-ai-notice" :class="rollbackNoticeTone">
			<span class="event-ai-notice-text">{{ rollbackNotice }}</span>
			<button type="button" @click="rollbackNotice = ''">×</button>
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
				<span class="event-ai-error-mark">!</span>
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
			<div id="event-ai-composer-card" :class="{ focused: composerFocused }">
				<div id="event-ai-composer-meta">
					<span class="event-ai-composer-chip">
						{{
							hasEvent
								? t('components.event-ai-composer-event.content')
								: t('components.event-ai-composer-project.content')
						}}
					</span>
					<span v-if="contextFiles.length > 0" class="event-ai-composer-chip index">
						{{ t('components.event-ai-scope-index-label.content') }}
						{{ contextFiles.length }}
					</span>
					<span v-if="draft.length > 0" class="event-ai-composer-count">
						{{ draft.length }}
					</span>
				</div>
				<textarea
					id="event-ai-input"
					ref="composerEl"
					v-model="draft"
					:placeholder="t('components.event-ai-input.placeholder')"
					@input="onComposerInput"
					@keydown="onComposerKeydown"
					@focus="composerFocused = true"
					@blur="composerFocused = false"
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
					<div class="event-ai-actions-left">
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
					</div>
					<div class="event-ai-actions-right">
						<span id="event-ai-composer-hint">
							{{ t('components.event-ai-composer-hint.content') }}
						</span>
						<button
							v-if="store.status === 'streaming'"
							id="event-ai-stop"
							type="button"
							@click="store.stop()"
						>
							{{ t('components.event-ai-stop.content') }}
						</button>
						<button
							id="event-ai-send"
							type="button"
							:disabled="!canSend"
							@click="onSend"
						>
							{{ t('components.event-ai-send.content') }}
							<span class="event-ai-send-arrow">↵</span>
						</button>
					</div>
				</div>
			</div>
		</div>
		<AssistantConfig v-if="configOpen" @close="configOpen = false" />
		<div v-if="rollbackTarget" id="event-ai-rollback-overlay" @click.self="closeRollback">
			<div id="event-ai-rollback-dialog">
				<div class="event-ai-rollback-title">
					{{ t('components.event-ai-rollback-dialog-title.content') }}
				</div>
				<div class="event-ai-rollback-text">
					{{
						fillNamed(t('components.event-ai-rollback-dialog-turns.content'), {
							count: rollbackPreview.turns
						})
					}}
				</div>
				<div v-if="rollbackPreview.hasChanges" class="event-ai-rollback-text warning">
					{{ t('components.event-ai-rollback-dialog-changes.content') }}
				</div>
				<div v-else class="event-ai-rollback-text">
					{{ t('components.event-ai-rollback-dialog-no-changes.content') }}
				</div>
				<div class="event-ai-rollback-actions">
					<button type="button" :disabled="rollbackBusy" @click="confirmRollback(false)">
						{{ t('components.event-ai-rollback-conversation-only.content') }}
					</button>
					<button
						class="primary"
						type="button"
						:disabled="rollbackBusy || !rollbackPreview.hasChanges"
						@click="confirmRollback(true)"
					>
						{{ t('components.event-ai-rollback-with-changes.content') }}
					</button>
					<button type="button" :disabled="rollbackBusy" @click="closeRollback">
						{{ t('components.event-ai-rollback-cancel.content') }}
					</button>
				</div>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { EventEditor } from '@app/commands/event-editor.ts';
import { countVisibleLines, getOpenEventItem, getProjectName } from '@app/services/ai/context.ts';
import { getAiConfig, saveAiConfig } from '@app/services/ai/config.ts';
import { openAiSettings } from '@app/services/ai/settings.ts';
import { extractGuids, resolveGuids, type GuidEntity } from '@app/services/ai/guid-index.ts';
import {
	ASSET_DRAG_MIME,
	parseAssetDragPaths,
	resolveContextFiles
} from '@app/services/ai/context-index.ts';
import {
	OBJECT_DRAG_MIME,
	parseObjectDrag,
	resolveObjectContextFiles
} from '@app/services/ai/object-drag.ts';
import { resourceIndexStatus } from '@app/services/ai/resource-index/index.ts';
import { SUPPORTED_SCOPES, getScopeStatuses, type ScopeStatus } from '@app/services/ai/scopes.ts';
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
const panelRoot = ref<HTMLElement | null>(null);
const composerEl = ref<HTMLTextAreaElement | null>(null);
const composerFocused = ref(false);
const dragActive = ref(false);
const contextExpanded = ref(false);
const contextIndexOpen = ref(true);
const expandedContextPath = ref('');
const scopeStatuses = ref<ScopeStatus[]>([]);
const contextFiles = computed(() => store.contextFiles);
const rollbackTarget = ref<ChatMessage | null>(null);
const rollbackPreview = ref<{ turns: number; hasChanges: boolean }>({
	turns: 0,
	hasChanges: false
});
const rollbackBusy = ref(false);
const rollbackNotice = ref('');
const rollbackNoticeTone = ref<'ok' | 'warn'>('ok');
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
	refreshScope();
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

const scopeHint = computed(() =>
	hasEvent.value
		? t('components.event-ai-scope-hint-event.content')
		: t('components.event-ai-scope-hint-project.content')
);

const fillNamed = (text: string, values: Record<string, string | number>): string =>
	text.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ''));

const projectLabel = computed(() => {
	const name = projectName.value.trim();
	const match = /[^\\/]+$/.exec(name);
	const base = match ? match[0] : name;
	return base.replace(/\.yamirpg$/i, '');
});

const scopeLinesText = computed(() =>
	fillNamed(t('components.event-ai-scope-lines.content'), { count: lineCount.value })
);

const scopeCoverageText = computed(() =>
	fillNamed(t('components.event-ai-scope-coverage.content'), {
		active: scopeStatuses.value.filter((scope) => scope.active).length,
		total: scopeStatuses.value.length
	})
);

const autoIndexText = computed(() => {
	switch (resourceIndexStatus.state) {
		case 'building':
			return fillNamed(t('components.event-ai-index-auto-building.content'), {
				done: resourceIndexStatus.progress.done,
				total: resourceIndexStatus.progress.total
			});
		case 'ready':
			return fillNamed(t('components.event-ai-index-auto-ready.content'), {
				count: resourceIndexStatus.total
			});
		case 'error':
			return t('components.event-ai-index-auto-error.content');
		default:
			return t('components.event-ai-index-auto-idle.content');
	}
});

function refreshScope(): void {
	scopeStatuses.value = getScopeStatuses();
}

function hasAssetDrag(event: DragEvent): boolean {
	const types = new Set(event.dataTransfer?.types ?? []);
	return types.has(ASSET_DRAG_MIME) || types.has(OBJECT_DRAG_MIME);
}

function onDragEnter(event: DragEvent): void {
	if (!hasAssetDrag(event)) return;
	event.preventDefault();
	event.stopPropagation();
	dragActive.value = true;
}

function onDragOver(event: DragEvent): void {
	if (!hasAssetDrag(event)) return;
	event.preventDefault();
	event.stopPropagation();
	if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
	dragActive.value = true;
}

function onDragLeave(event: DragEvent): void {
	const root = panelRoot.value;
	const next = event.relatedTarget;
	if (root && next instanceof Node && root.contains(next)) return;
	dragActive.value = false;
}

function onDrop(event: DragEvent): void {
	if (!hasAssetDrag(event)) return;
	event.preventDefault();
	event.stopPropagation();
	dragActive.value = false;
	if (!event.dataTransfer) return;
	const types = Array.from(event.dataTransfer.types);
	const files = types.includes(OBJECT_DRAG_MIME)
		? resolveObjectContextFiles(parseObjectDrag(event.dataTransfer))
		: resolveContextFiles(parseAssetDragPaths(event.dataTransfer));
	if (files.length === 0) return;
	store.addContextFiles(files);
	contextExpanded.value = true;
	contextIndexOpen.value = true;
}

const contextKeyOf = (file: { key?: string; path: string }): string => file.key || file.path;

function toggleContextFile(key: string): void {
	expandedContextPath.value = expandedContextPath.value === key ? '' : key;
}

function onRemoveContextFile(key: string): void {
	store.removeContextFile(key);
	if (expandedContextPath.value === key) expandedContextPath.value = '';
}

function onClearContextFiles(): void {
	store.clearContextFiles();
	expandedContextPath.value = '';
}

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
	'animation-motion': 'components.event-ai-guid-kind-animation-motion.content',
	'animation-layer': 'components.event-ai-guid-kind-animation-layer.content',
	'particle-layer': 'components.event-ai-guid-kind-particle-layer.content',
	tileset: 'components.event-ai-guid-kind-tileset.content',
	autotile: 'components.event-ai-guid-kind-autotile.content',
	image: 'components.event-ai-guid-kind-image.content',
	audio: 'components.event-ai-guid-kind-audio.content',
	video: 'components.event-ai-guid-kind-video.content',
	font: 'components.event-ai-guid-kind-font.content',
	team: 'components.event-ai-guid-kind-team.content',
	project: 'components.event-ai-guid-kind-project.content',
	attribute: 'components.event-ai-guid-kind-attribute.content',
	enumeration: 'components.event-ai-guid-kind-enumeration.content',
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

function resizeComposer(): void {
	const element = composerEl.value;
	if (!element) return;
	element.style.height = 'auto';
	element.style.height = `${Math.min(Math.max(element.scrollHeight, 64), 168)}px`;
}

const onComposerInput = (): void => {
	resizeComposer();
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
	void nextTick(() => {
		resizeComposer();
		scrollToBottom();
	});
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

function onRollbackMessage(message: ChatMessage): void {
	rollbackNotice.value = '';
	rollbackTarget.value = message;
	rollbackPreview.value = store.rollbackInfo(message);
}

function closeRollback(): void {
	if (rollbackBusy.value) return;
	rollbackTarget.value = null;
}

async function confirmRollback(revertChanges: boolean): Promise<void> {
	const target = rollbackTarget.value;
	if (!target || rollbackBusy.value) return;
	rollbackBusy.value = true;
	try {
		const result = await store.rollbackFrom(target, revertChanges);
		const parts = [
			fillNamed(t('components.event-ai-rollback-result-conversation.content'), {
				count: result.removed
			})
		];
		if (result.outcome) {
			parts.push(
				fillNamed(t('components.event-ai-rollback-result-changes.content'), {
					count: result.outcome.reverted
				})
			);
		}
		const issues = [...(result.outcome?.errors ?? []), ...(result.outcome?.skipped ?? [])];
		if (issues.length > 0) {
			parts.push(
				fillNamed(t('components.event-ai-rollback-result-warning.content'), {
					count: issues.length
				})
			);
			parts.push(issues.slice(0, 2).join('；'));
			rollbackNoticeTone.value = 'warn';
		} else {
			rollbackNoticeTone.value = 'ok';
		}
		rollbackNotice.value = parts.join(' ');
		rollbackTarget.value = null;
		await nextTick(scrollToBottom);
	} catch (error) {
		rollbackNoticeTone.value = 'warn';
		rollbackNotice.value = (error as Error)?.message ?? '回退失败';
		rollbackTarget.value = null;
	} finally {
		rollbackBusy.value = false;
	}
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

const onPointerUpScopeRefresh = (): void => refreshScope();
const onWindowDragEnd = (): void => {
	dragActive.value = false;
};

onMounted(() => {
	refresh();
	window.addEventListener('pointerup', onPointerUpScopeRefresh, true);
	window.addEventListener('dragend', onWindowDragEnd);
	window.addEventListener('drop', onWindowDragEnd);
});

onUnmounted(() => {
	window.removeEventListener('pointerup', onPointerUpScopeRefresh, true);
	window.removeEventListener('dragend', onWindowDragEnd);
	window.removeEventListener('drop', onWindowDragEnd);
});
</script>

<style lang="scss">
#ai-assistant-panel {
	position: absolute;
	top: 2px;
	left: 8px;
	right: 8px;
	bottom: 8px;
	display: flex;
	flex-direction: column;
	row-gap: 5px;
}

#event-ai-drop-overlay {
	position: absolute;
	inset: 0;
	z-index: 12;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	row-gap: 5px;
	background-color: color-mix(in srgb, var(--window-background) 86%, transparent);
	border: 2px dashed var(--text-color-active);
	border-radius: 6px;
	pointer-events: none;
	color: var(--text-color);
}

#event-ai-drop-overlay .event-ai-drop-icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 34px;
	height: 34px;
	border: 1px solid var(--text-color-active);
	border-radius: 50%;
	color: var(--text-color-active);
	font-size: 20px;
	line-height: 1;
}

#event-ai-drop-overlay .event-ai-drop-title {
	font-size: 13px;
	font-weight: bold;
	line-height: 18px;
}

#event-ai-drop-overlay .event-ai-drop-hint {
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 16px;
}

#event-ai-context {
	position: static;
	display: flex;
	align-items: center;
	column-gap: 5px;
	flex: 0 0 auto;
	width: 100%;
	height: 26px;
	padding: 0 6px;
	background-color: var(--input-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 4px;
	color: var(--text-color-unit);
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
	line-height: 16px;
	text-align: left;
	overflow: hidden;
}

#event-ai-context:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-context .event-ai-scope-mode {
	flex: 0 0 auto;
	padding: 0 5px;
	background-color: var(--text-color-active);
	color: var(--window-background);
	border-radius: 2px;
	font-size: 10px;
	font-weight: bold;
	line-height: 15px;
}

#event-ai-context .event-ai-scope-mode.project {
	background-color: var(--text-color-unit);
}

#event-ai-context .event-ai-scope-name {
	flex: 1 1 auto;
	min-width: 0;
	overflow: hidden;
	color: var(--text-color);
	font-size: 11px;
	font-weight: bold;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-context .event-ai-scope-lines {
	flex: 0 0 auto;
	padding: 0 4px;
	background-color: var(--tab-item-background);
	border-radius: 2px;
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 15px;
}

#event-ai-context .event-ai-context-meta {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	column-gap: 4px;
	min-width: 0;
	color: var(--text-color-unit);
	font-size: 9px;
	white-space: nowrap;
}

#event-ai-context .event-ai-context-auto {
	max-width: 96px;
	overflow: hidden;
	text-overflow: ellipsis;
}

#event-ai-context .event-ai-context-coverage {
	color: var(--text-color-active);
	opacity: 0.85;
}

#event-ai-context .event-ai-context-chevron {
	flex: 0 0 auto;
	color: var(--text-color-unit);
	font-size: 10px;
}

#event-ai-context-detail {
	display: flex;
	flex: 0 0 auto;
	flex-direction: column;
	row-gap: 4px;
	max-height: 220px;
	overflow-y: auto;
	padding: 5px;
	background-color: var(--input-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 4px;
}

#event-ai-context-detail .event-ai-scope-chips {
	display: flex;
	flex-wrap: wrap;
	column-gap: 4px;
	row-gap: 2px;
	overflow: hidden;
}

#event-ai-context-detail .event-ai-scope-chip {
	display: inline-flex;
	align-items: center;
	column-gap: 3px;
	padding: 0 4px;
	background-color: var(--tab-item-background);
	border: 1px solid transparent;
	border-radius: 2px;
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 15px;
	white-space: nowrap;
}

#event-ai-context-detail .event-ai-scope-chip.active {
	border-color: var(--tab-item-border);
	color: var(--text-color);
}

#event-ai-context-detail .event-ai-scope-chip.index {
	margin-left: auto;
}

#event-ai-context-detail .event-ai-scope-note {
	overflow: hidden;
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 14px;
	white-space: nowrap;
	text-overflow: ellipsis;
	opacity: 0.85;
}

#event-ai-context-detail .event-ai-scope-dot {
	width: 4px;
	height: 4px;
	border-radius: 50%;
	background-color: var(--text-color-unit);
	opacity: 0.55;
}

#event-ai-context-detail .event-ai-scope-chip.active .event-ai-scope-dot {
	background-color: var(--text-color-active);
	opacity: 1;
}

#event-ai-index {
	flex: 0 0 auto;
	overflow: hidden;
	background-color: var(--input-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 4px;
}

#event-ai-index-toggle {
	position: static;
	display: flex;
	align-items: center;
	column-gap: 5px;
	width: 100%;
	height: 22px;
	padding: 0 6px;
	background: none;
	border: none;
	border-radius: 0;
	color: var(--text-color);
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
	text-align: left;
}

#event-ai-index-toggle:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-index .event-ai-index-title {
	color: var(--text-color);
	font-weight: bold;
}

#event-ai-index .event-ai-index-count {
	min-width: 16px;
	padding: 0 4px;
	background-color: var(--text-color-active);
	border-radius: 8px;
	color: var(--window-background);
	font-size: 10px;
	font-weight: bold;
	line-height: 14px;
	text-align: center;
}

#event-ai-index .event-ai-index-auto {
	flex: 1 1 auto;
	min-width: 0;
	overflow: hidden;
	color: var(--text-color-unit);
	font-size: 10px;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-index .event-ai-index-chevron {
	flex: 0 0 auto;
	color: var(--text-color-unit);
	font-size: 12px;
}

#event-ai-index-body {
	max-height: 126px;
	overflow-y: auto;
	padding: 3px 5px 4px;
	border-top: 1px solid var(--fieldset-border);
}

#event-ai-index-empty {
	padding: 4px 2px;
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 16px;
}

#event-ai-index-rows {
	display: flex;
	flex-direction: column;
	row-gap: 2px;
}

#event-ai-index .event-ai-index-row {
	position: relative;
	display: flex;
	align-items: center;
	column-gap: 4px;
	min-height: 20px;
	padding: 1px 3px;
	border-radius: 2px;
	cursor: pointer;
}

#event-ai-index .event-ai-index-row:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-index .event-ai-index-kind {
	flex: 0 0 auto;
	padding: 0 3px;
	background-color: var(--tab-item-background);
	border-radius: 2px;
	color: var(--text-color-active);
	font-size: 9px;
	line-height: 14px;
}

#event-ai-index .event-ai-index-name {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	color: var(--text-color);
	font-size: 11px;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-index .event-ai-index-path {
	flex: 1 1 auto;
	min-width: 0;
	overflow: hidden;
	color: var(--text-color-unit);
	font-size: 10px;
	white-space: nowrap;
	text-overflow: ellipsis;
}

#event-ai-index .event-ai-index-remove {
	position: static;
	flex: 0 0 auto;
	width: 16px;
	height: 16px;
	padding: 0;
	background: none;
	border: none;
	border-radius: 2px;
	color: var(--text-color-unit);
	cursor: pointer;
	font-family: inherit;
	font-size: 13px;
	line-height: 14px;
}

#event-ai-index .event-ai-index-remove:hover {
	background-color: var(--tab-item-background-hover);
	color: var(--command-color-invalid-wave);
}

#event-ai-index .event-ai-index-summary {
	flex: 1 1 100%;
	padding: 2px 4px 3px;
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 15px;
	white-space: normal;
}

#event-ai-index .event-ai-index-footer {
	display: flex;
	justify-content: flex-end;
	padding-top: 3px;
}

#event-ai-index .event-ai-index-footer button {
	position: static;
	width: auto;
	height: 18px;
	padding: 0 5px;
	background: none;
	border: 1px solid var(--tab-item-border);
	border-radius: 2px;
	color: var(--text-color-unit);
	cursor: pointer;
	font-family: inherit;
	font-size: 10px;
}

#event-ai-index .event-ai-index-footer button:hover {
	background-color: var(--tab-item-background-hover);
	color: var(--text-color);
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
	flex-direction: column;
	align-items: center;
	justify-content: center;
	row-gap: 4px;
	height: 100%;
	padding: 0 16px;
	text-align: center;
	color: var(--text-color-unit);
	font-size: 12px;
	line-height: 18px;
}

#event-ai-empty .event-ai-empty-icon {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 34px;
	height: 34px;
	margin-bottom: 2px;
	border: 1px solid var(--fieldset-border);
	border-radius: 50%;
	background-color: var(--tab-item-background);
	color: var(--text-color-active);
	font-size: 18px;
}

#event-ai-empty .event-ai-empty-title {
	color: var(--text-color);
	font-size: 13px;
	font-weight: bold;
	line-height: 18px;
}

#event-ai-empty .text {
	max-width: 260px;
}

#event-ai-empty .event-ai-empty-hints {
	padding: 1px 6px;
	background-color: var(--tab-item-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 10px;
	color: var(--text-color-unit);
	font-size: 10px;
	line-height: 16px;
}

#event-ai-composer {
	position: relative;
	flex: 0 0 auto;
	display: flex;
	flex-direction: column;
	row-gap: 4px;
}

#event-ai-composer-card {
	display: flex;
	flex-direction: column;
	background-color: var(--input-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 5px;
	transition:
		border-color 120ms ease,
		box-shadow 120ms ease;
}

#event-ai-composer-card.focused {
	border-color: var(--text-color-active);
	box-shadow: 0 0 0 1px color-mix(in srgb, var(--text-color-active) 45%, transparent);
}

#event-ai-composer-meta {
	display: flex;
	align-items: center;
	column-gap: 4px;
	padding: 4px 6px 0;
}

#event-ai-composer-meta .event-ai-composer-chip {
	padding: 0 4px;
	background-color: var(--tab-item-background);
	border-radius: 2px;
	color: var(--text-color-unit);
	font-size: 9px;
	line-height: 14px;
}

#event-ai-composer-meta .event-ai-composer-chip.index {
	color: var(--text-color-active);
}

#event-ai-composer-meta .event-ai-composer-count {
	margin-left: auto;
	color: var(--text-color-unit);
	font-size: 9px;
	line-height: 14px;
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
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	column-gap: 5px;
	max-height: 72px;
	overflow-y: auto;
	padding: 4px 6px;
	background-color: color-mix(in srgb, var(--command-color-invalid-wave) 10%, transparent);
	border: 1px solid color-mix(in srgb, var(--command-color-invalid-wave) 38%, transparent);
	border-radius: 4px;
	color: var(--command-color-invalid-wave);
	font-size: 11px;
	line-height: 16px;
}

#event-ai-error .event-ai-error-mark {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 14px;
	height: 14px;
	border-radius: 50%;
	background-color: var(--command-color-invalid-wave);
	color: var(--window-background);
	font-size: 10px;
	font-weight: bold;
	line-height: 1;
}

#event-ai-notice {
	display: flex;
	align-items: flex-start;
	column-gap: 6px;
	max-height: 54px;
	overflow-y: auto;
	padding: 4px 6px;
	background-color: var(--tab-item-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 4px;
	color: var(--text-color);
	font-size: 10px;
	line-height: 15px;
}

#event-ai-notice.warn {
	background-color: color-mix(in srgb, var(--command-color-invalid-wave) 10%, transparent);
	border-color: color-mix(in srgb, var(--command-color-invalid-wave) 35%, transparent);
	color: var(--command-color-invalid-wave);
}

#event-ai-notice .event-ai-notice-text {
	flex: 1 1 auto;
	min-width: 0;
}

#event-ai-notice button {
	position: static;
	width: 14px;
	height: 14px;
	padding: 0;
	background: none;
	border: none;
	color: inherit;
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
	line-height: 12px;
}

#event-ai-rollback-overlay {
	position: absolute;
	inset: 0;
	z-index: 20;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 16px;
	background-color: color-mix(in srgb, var(--window-background) 55%, transparent);
}

#event-ai-rollback-dialog {
	width: 100%;
	max-width: 320px;
	padding: 10px;
	background-color: var(--window-background);
	border: 1px solid var(--fieldset-border);
	border-radius: 5px;
	box-shadow: 0 8px 24px rgb(0 0 0 / 38%);
}

#event-ai-rollback-dialog .event-ai-rollback-title {
	margin-bottom: 6px;
	color: var(--text-color);
	font-size: 13px;
	font-weight: bold;
	line-height: 18px;
}

#event-ai-rollback-dialog .event-ai-rollback-text {
	margin-bottom: 5px;
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 16px;
}

#event-ai-rollback-dialog .event-ai-rollback-text.warning {
	color: var(--command-color-invalid-wave);
}

#event-ai-rollback-dialog .event-ai-rollback-actions {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	column-gap: 5px;
	row-gap: 5px;
	margin-top: 8px;
}

#event-ai-rollback-dialog .event-ai-rollback-actions button {
	position: static;
	width: auto;
	height: 22px;
	padding: 0 8px;
	background-color: var(--tab-item-background);
	color: var(--text-color);
	border: 1px solid var(--fieldset-border);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 11px;
}

#event-ai-rollback-dialog .event-ai-rollback-actions button:hover:not(:disabled) {
	background-color: var(--tab-item-background-hover);
}

#event-ai-rollback-dialog .event-ai-rollback-actions button.primary {
	background-color: var(--text-color-active);
	border-color: var(--text-color-active);
	color: var(--window-background);
	font-weight: bold;
}

#event-ai-rollback-dialog .event-ai-rollback-actions button:disabled {
	opacity: 0.45;
	cursor: default;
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
	min-height: 64px;
	max-height: 168px;
	height: 64px;
	resize: none;
	box-sizing: border-box;
	padding: 4px 8px;
	background: transparent;
	color: var(--text-color);
	border: none;
	border-radius: 0;
	font-family: inherit;
	font-size: 12px;
	line-height: 18px;
}

#event-ai-input:focus {
	outline: none;
}

#event-ai-actions {
	display: flex;
	align-items: center;
	justify-content: space-between;
	column-gap: 6px;
	padding: 4px 6px 5px;
	border-top: 1px solid var(--fieldset-border);
}

#event-ai-actions .event-ai-actions-left,
#event-ai-actions .event-ai-actions-right {
	display: flex;
	align-items: center;
	column-gap: 4px;
}

#event-ai-composer-hint {
	color: var(--text-color-unit);
	font-size: 9px;
	line-height: 14px;
	white-space: nowrap;
}

#event-ai-send {
	position: static;
	width: auto;
	min-width: 54px;
	height: 22px;
	padding: 0 8px;
	background-color: var(--text-color-active);
	color: var(--window-background);
	border: 1px solid var(--text-color-active);
	border-radius: 2px;
	cursor: pointer;
	font-family: inherit;
	font-size: 12px;
	font-weight: bold;
}

#event-ai-send:hover:not(:disabled) {
	background-color: color-mix(in srgb, var(--text-color-active) 85%, var(--text-color));
}

#event-ai-send .event-ai-send-arrow {
	margin-left: 3px;
	font-family: var(--font-family-mono);
	font-size: 11px;
	opacity: 0.8;
}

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
