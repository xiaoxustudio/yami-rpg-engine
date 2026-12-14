<template>
	<div class="event-ai-project">
		<div class="event-ai-project-title">
			{{ t('components.event-ai-project-title.content') }}
		</div>
		<div class="event-ai-project-ops">
			<div
				v-for="(op, index) in proposal.ops"
				:key="index"
				class="event-ai-project-op"
				:class="{ danger: op.op.endsWith('.delete') }"
			>
				<span class="event-ai-project-kind">{{ actionLabel(op.op) }}</span>
				<span class="event-ai-project-target">{{ targetLabel(op) }}</span>
				<span v-if="detailOf(op)" class="event-ai-project-detail">{{ detailOf(op) }}</span>
			</div>
		</div>
		<div v-if="hasDelete" class="event-ai-project-warning">
			{{ t('components.event-ai-project-delete-warning.content') }}
		</div>
		<div v-if="hasUpdate" class="event-ai-project-warning">
			{{ t('components.event-ai-project-save-hint.content') }}
		</div>
		<div v-if="hasObject" class="event-ai-project-note">
			{{ t('components.event-ai-project-object-hint.content') }}
		</div>
		<div v-if="wait" class="event-ai-project-wait">
			<div class="event-ai-project-wait-title">
				{{ t('components.event-ai-project-wait-title.content') }}
			</div>
			<div class="event-ai-project-wait-reason">{{ wait.reason }}：{{ wait.name }}</div>
			<div v-if="waitState === 'condition'" class="event-ai-project-waiting">
				{{ t('components.event-ai-project-waiting.content') }}
			</div>
			<div v-else class="event-ai-project-wait-hint">
				{{ t('components.event-ai-project-wait-hint.content') }}
			</div>
		</div>
		<div v-if="results && results.length > 0" class="event-ai-project-results">
			<div
				v-for="(result, index) in results"
				:key="index"
				class="event-ai-project-result"
				:class="{ failed: !result.ok }"
			>
				<span class="event-ai-project-result-mark">{{ result.ok ? '✓' : '×' }}</span>
				<span class="event-ai-project-result-target">{{ result.target }}</span>
				<span v-if="result.message" class="event-ai-project-result-message">
					{{ result.message }}
				</span>
			</div>
		</div>
		<div class="event-ai-project-actions">
			<template v-if="wait">
				<template v-if="waitState === 'condition'">
					<button type="button" @click="emit('cancel')">
						{{ t('components.event-ai-project-wait-cancel.content') }}
					</button>
				</template>
				<template v-else>
					<button class="event-ai-project-confirm" type="button" @click="emit('accept')">
						{{ t('components.event-ai-project-wait-accept.content') }}
					</button>
					<button type="button" @click="emit('decline')">
						{{ t('components.event-ai-project-wait-decline.content') }}
					</button>
				</template>
			</template>
			<template v-else-if="!executed">
				<template v-if="confirming">
					<button class="event-ai-project-confirm" type="button" @click="onConfirm">
						{{ t('components.event-ai-project-confirm.content') }}
					</button>
					<button type="button" @click="confirming = false">
						{{ t('components.event-ai-project-cancel.content') }}
					</button>
				</template>
				<button v-else type="button" @click="onExecute">
					{{ t('components.event-ai-project-execute.content') }}
				</button>
			</template>
			<span v-else class="event-ai-project-done">
				{{ t('components.event-ai-project-done.content') }}
			</span>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Data } from '@app/data/data-object.ts';
import type {
	ProjectActionOp,
	ProjectActionProposal,
	ProjectActionResult,
	ProjectActionWait
} from '@app/services/ai/project-actions/types.ts';

interface Props {
	proposal: ProjectActionProposal;
	results?: ProjectActionResult[];
	executed?: boolean;
	wait?: ProjectActionWait;
	waitState?: 'decision' | 'condition';
}

const props = defineProps<Props>();

const emit = defineEmits<{
	execute: [];
	accept: [];
	decline: [];
	cancel: [];
}>();

const { t } = useI18n();
const confirming = ref(false);

const TYPE_KEYS: Record<string, string> = {
	actor: 'components.event-ai-project-type-actor.content',
	skill: 'components.event-ai-project-type-skill.content',
	item: 'components.event-ai-project-type-item.content',
	equipment: 'components.event-ai-project-type-equipment.content',
	state: 'components.event-ai-project-type-state.content',
	trigger: 'components.event-ai-project-type-trigger.content',
	event: 'components.event-ai-project-type-event.content',
	attribute: 'components.event-ai-project-type-attribute.content',
	scene: 'components.event-ai-project-type-scene.content',
	ui: 'components.event-ai-project-type-ui.content'
};

const ACTION_KEYS: Record<string, string> = {
	'entity.create': 'components.event-ai-project-create.content',
	'entity.update': 'components.event-ai-project-update.content',
	'entity.rename': 'components.event-ai-project-rename.content',
	'entity.delete': 'components.event-ai-project-delete.content',
	'attribute.create': 'components.event-ai-project-create.content',
	'attribute.update': 'components.event-ai-project-update.content',
	'attribute.delete': 'components.event-ai-project-delete.content',
	'object.create': 'components.event-ai-project-create.content',
	'object.update': 'components.event-ai-project-update.content',
	'object.delete': 'components.event-ai-project-delete.content'
};

const actionLabel = (op: string): string =>
	t(ACTION_KEYS[op] ?? 'components.event-ai-project-update.content');

const typeLabel = (type: string): string =>
	t(TYPE_KEYS[type] ?? 'components.event-ai-project-type-actor.content');

const patchKeys = (patch: Record<string, unknown> | undefined): string =>
	Object.keys(patch ?? {}).join(', ');

const targetLabel = (op: ProjectActionOp): string => {
	if (op.op === 'attribute.create') {
		return `${typeLabel('attribute')} · ${op.group}/${op.key}`;
	}
	if (op.op === 'attribute.update' || op.op === 'attribute.delete') {
		return `${typeLabel('attribute')} · ${op.id}`;
	}
	if (op.op === 'object.create') {
		return `${typeLabel(op.assetType)} · ${op.class}`;
	}
	if (op.op === 'object.update' || op.op === 'object.delete') {
		return `${typeLabel(op.assetType)} · ${op.presetId}`;
	}
	const type = typeLabel(op.type);
	if (op.op === 'entity.create') return `${type} · ${op.name}`;
	const meta = Data.manifest?.guidMap?.[op.id];
	const name = meta?.file?.basename;
	return `${type} · ${name || op.id}`;
};

const detailOf = (op: ProjectActionOp): string => {
	if (op.op === 'attribute.create') return `${op.type}${op.folder ? ` · ${op.folder}` : ''}`;
	if (op.op === 'attribute.update') return patchKeys(op.patch);
	if (op.op === 'object.create') return op.fields ? patchKeys(op.fields) : '';
	if (op.op === 'object.update') return patchKeys(op.patch);
	if (op.op === 'entity.rename') return `→ ${op.name}`;
	if (op.op === 'entity.update') {
		const keys = Object.keys(op.patch ?? {});
		if (op.attributes) keys.push('attributes');
		return keys.join(', ');
	}
	return '';
};

const hasDelete = computed(() =>
	props.proposal.ops.some(
		(op) =>
			op.op === 'entity.delete' || op.op === 'attribute.delete' || op.op === 'object.delete'
	)
);
const hasUpdate = computed(() =>
	props.proposal.ops.some(
		(op) =>
			op.op === 'entity.update' ||
			op.op === 'attribute.create' ||
			op.op === 'attribute.update' ||
			op.op === 'attribute.delete' ||
			op.op === 'object.create' ||
			op.op === 'object.update' ||
			op.op === 'object.delete'
	)
);
const hasObject = computed(() => props.proposal.ops.some((op) => op.op.startsWith('object.')));

function onExecute(): void {
	if (hasDelete.value) {
		confirming.value = true;
		return;
	}
	emit('execute');
}

function onConfirm(): void {
	confirming.value = false;
	emit('execute');
}
</script>

<style lang="scss">
#event-ai-messages .event-ai-project {
	margin-top: 6px;
	padding: 6px;
	border: var(--tab-item-border);
	border-radius: 2px;
	background-color: var(--fieldset-background);
}

#event-ai-messages .event-ai-project-title {
	margin-bottom: 4px;
	color: var(--text-color-active);
	font-size: 12px;
	font-weight: bold;
	line-height: 16px;
}

#event-ai-messages .event-ai-project-ops {
	display: flex;
	flex-direction: column;
	row-gap: 2px;
}

#event-ai-messages .event-ai-project-op {
	display: flex;
	flex-wrap: wrap;
	column-gap: 4px;
	color: var(--text-color);
	font-size: 11px;
	line-height: 16px;
}

#event-ai-messages .event-ai-project-op.danger {
	color: var(--command-color-invalid-wave);
}

#event-ai-messages .event-ai-project-kind {
	font-weight: bold;
}

#event-ai-messages .event-ai-project-detail {
	color: var(--text-color-unit);
}

#event-ai-messages .event-ai-project-warning {
	margin-top: 4px;
	color: var(--command-color-invalid-wave);
	font-size: 11px;
	line-height: 15px;
}

#event-ai-messages .event-ai-project-note {
	margin-top: 4px;
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 15px;
}

#event-ai-messages .event-ai-project-wait {
	margin-top: 6px;
	padding: 4px 6px;
	background-color: var(--input-background);
	border: var(--tab-item-border);
	border-radius: 2px;
}
#event-ai-messages .event-ai-project-wait-title {
	color: var(--text-color-active);
	font-size: 11px;
	font-weight: bold;
	line-height: 15px;
}

#event-ai-messages .event-ai-project-wait-reason {
	color: var(--text-color);
	font-size: 11px;
	line-height: 16px;
}

#event-ai-messages .event-ai-project-wait-hint,
#event-ai-messages .event-ai-project-waiting {
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 15px;
}

#event-ai-messages .event-ai-project-results {
	display: flex;
	flex-direction: column;
	row-gap: 2px;
	margin-top: 4px;
}

#event-ai-messages .event-ai-project-result {
	display: flex;
	flex-wrap: wrap;
	column-gap: 4px;
	color: var(--text-color);
	font-size: 11px;
	line-height: 15px;
}

#event-ai-messages .event-ai-project-result.failed {
	color: var(--command-color-invalid-wave);
}

#event-ai-messages .event-ai-project-result-message {
	color: var(--text-color-unit);
}

#event-ai-messages .event-ai-project-actions {
	display: flex;
	justify-content: flex-end;
	column-gap: 4px;
	margin-top: 6px;
}

#event-ai-messages .event-ai-project-actions button {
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
	font-size: 11px;
}

#event-ai-messages .event-ai-project-actions button:hover {
	background-color: var(--tab-item-background-hover);
}

#event-ai-messages .event-ai-project-confirm {
	color: var(--command-color-invalid-wave);
}

#event-ai-messages .event-ai-project-done {
	color: var(--text-color-unit);
	font-size: 11px;
	line-height: 22px;
}
</style>
