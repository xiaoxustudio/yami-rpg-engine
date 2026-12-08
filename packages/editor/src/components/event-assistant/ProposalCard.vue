<template>
	<div class="event-ai-proposal">
		<div class="event-ai-proposal-title">
			{{ t('components.event-ai-proposal-title.content') }}
		</div>
		<div class="event-ai-proposal-list">
			<div
				v-for="(row, index) in rows"
				:key="index"
				class="event-ai-proposal-row"
				:style="{ paddingLeft: row.depth * 12 + 'px' }"
			>
				<span class="event-ai-proposal-name">{{ row.name }}</span>
				<span v-if="row.params" class="event-ai-proposal-params">{{ row.params }}</span>
			</div>
		</div>
		<button class="event-ai-proposal-apply" type="button" @click="emit('apply')">
			{{ t('components.event-ai-proposal-insert.content') }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Command } from '@app/commands/command-object.ts';
import type { CommandProposal, ProposalCommand } from '@app/services/ai/types.ts';

interface Props {
	proposal: CommandProposal;
}

interface Row {
	name: string;
	params: string;
	depth: number;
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

const paramsOf = (params: Record<string, unknown>): string => {
	const keys = Object.keys(params ?? {});
	if (keys.length === 0) return '';
	const text = keys.map((key) => `${key}=${JSON.stringify(params[key])}`).join(' ');
	return text.length > 80 ? `${text.slice(0, 77)}...` : text;
};

const flatten = (commands: ProposalCommand[], depth: number, out: Row[]): void => {
	for (const command of commands) {
		out.push({
			name: nameOf(command.id),
			params: paramsOf(command.params),
			depth
		});
		if (Array.isArray(command.commands) && command.commands.length > 0) {
			flatten(command.commands, depth + 1, out);
		}
	}
};

const rows = computed<Row[]>(() => {
	const out: Row[] = [];
	flatten(props.proposal.commands, 0, out);
	return out;
});
</script>

<style>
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

#event-ai-messages .event-ai-proposal-params {
	margin-left: 4px;
	color: var(--text-color-unit);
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

#event-ai-messages .event-ai-proposal-apply:hover {
	background-color: var(--tab-item-background-hover);
}
</style>
