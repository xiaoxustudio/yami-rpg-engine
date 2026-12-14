<template>
	<div class="event-ai-proposal">
		<div class="event-ai-proposal-title">
			{{ actionTitle }}
		</div>
		<div v-if="rows.length > 0" class="event-ai-proposal-list">
			<div
				v-for="(row, index) in rows"
				:key="index"
				class="event-ai-proposal-row"
				:style="{ paddingLeft: row.depth * 12 + 'px' }"
			>
				<span class="event-ai-proposal-name">{{ row.name }}</span>
				<span class="event-ai-proposal-text">
					{{ row.text || t('components.event-ai-proposal-empty.content') }}
				</span>
			</div>
		</div>
		<div v-if="scriptOnly" class="event-ai-proposal-script-warning">
			{{ t('components.event-ai-proposal-script-warning.content') }}
		</div>
		<button class="event-ai-proposal-apply" type="button" @click="emit('apply')">
			{{
				action === 'insert'
					? t('components.event-ai-proposal-insert.content')
					: t('components.event-ai-proposal-apply.content')
			}}
		</button>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Command } from '@app/commands/command-object.ts';
import { isScriptOnly } from '@app/services/ai/apply.ts';
import type { CommandProposal, ProposalCommand } from '@app/services/ai/types.ts';

interface Props {
	proposal: CommandProposal;
}

const props = defineProps<Props>();

const emit = defineEmits<{
	apply: [];
}>();

const { t } = useI18n();

const nameOf = (id: string): string => {
	const map = Command.custom?.commandNameMap as Record<string, string> | null | undefined;
	const name = map?.[id];
	return typeof name === 'string' && name.length > 0 ? name : id;
};

interface Row {
	id: string;
	text: string;
	depth: number;
	name: string;
}

const paramsSummary = (params: Record<string, unknown>): string => {
	try {
		const text = JSON.stringify(params ?? {});
		return text.length > 100 ? `${text.slice(0, 97)}...` : text;
	} catch {
		return '';
	}
};

const rows = computed<Row[]>(() => {
	const out: Row[] = [];
	const walk = (commands: ProposalCommand[], depth: number): void => {
		for (const command of commands) {
			out.push({
				id: command.id,
				text: paramsSummary(command.params),
				depth,
				name: nameOf(command.id)
			});
			if (Array.isArray(command.commands)) walk(command.commands, depth + 1);
		}
	};
	walk(props.proposal.commands, 0);
	return out;
});

const scriptOnly = computed(() => isScriptOnly(props.proposal.commands));

const action = computed(() => props.proposal.action ?? 'insert');

const actionTitle = computed(() => {
	const range = props.proposal.range;
	if (action.value === 'clear') {
		return t('components.event-ai-proposal-action-clear.content');
	}
	if (action.value === 'delete') {
		return t('components.event-ai-proposal-action-delete.content', {
			start: range?.start ?? '',
			end: range?.end ?? ''
		});
	}
	if (action.value === 'replace') {
		return t('components.event-ai-proposal-action-replace.content', {
			start: range?.start ?? '',
			end: range?.end ?? ''
		});
	}
	return t('components.event-ai-proposal-title.content');
});
</script>

<style lang="scss">
#event-ai-messages .event-ai-proposal {
	margin-top: 6px;
	padding: 4px;
	border: var(--tab-item-border);
	border-radius: 2px;
	background-color: var(--input-background);
}

#event-ai-messages .event-ai-proposal-title {
	font-size: 11px;
	line-height: 16px;
	color: var(--text-color-unit);
}

#event-ai-messages .event-ai-proposal-list {
	max-height: 160px;
	overflow-y: auto;
}

#event-ai-messages .event-ai-proposal-row {
	font-size: 12px;
	line-height: 16px;
	white-space: pre-wrap;
}

#event-ai-messages .event-ai-proposal-name {
	color: var(--text-color);
}

#event-ai-messages .event-ai-proposal-text {
	margin-left: 4px;
	color: var(--text-color-unit);
}

#event-ai-messages .event-ai-proposal-row.empty .event-ai-proposal-text {
	color: var(--command-color-invalid-wave);
}

#event-ai-messages .event-ai-proposal-script-warning {
	margin-top: 4px;
	font-size: 11px;
	line-height: 15px;
	color: var(--command-color-invalid-wave);
}

#event-ai-messages .event-ai-proposal-warning {
	margin-top: 4px;
	font-size: 11px;
	line-height: 15px;
	color: var(--command-color-invalid-wave);
}

#event-ai-messages .event-ai-proposal-apply {
	position: static;
	width: auto;
	margin-top: 4px;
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

#event-ai-messages .event-ai-proposal-apply:hover:not(:disabled) {
	background-color: var(--tab-item-background-hover);
}

#event-ai-messages .event-ai-proposal-apply:disabled {
	opacity: 0.5;
	cursor: default;
}
</style>
