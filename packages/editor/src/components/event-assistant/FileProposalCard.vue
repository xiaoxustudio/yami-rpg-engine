<template>
	<div class="event-ai-file-proposal">
		<div class="event-ai-file-title">
			{{ t('components.event-ai-file-title.content') }}
		</div>
		<div v-for="(op, index) in proposal.ops" :key="index" class="event-ai-file-row">
			<span class="event-ai-file-action">
				{{
					op.action === 'write'
						? t('components.event-ai-file-write.content', { path: op.path })
						: t('components.event-ai-file-delete.content', { path: op.path })
				}}
			</span>
		</div>
		<button class="event-ai-file-apply" type="button" @click="emit('apply')">
			{{ t('components.event-ai-file-apply.content') }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { FileProposal } from '@app/services/ai/file-access.ts';

interface Props {
	proposal: FileProposal;
}

defineProps<Props>();

const emit = defineEmits<{
	apply: [];
}>();

const { t } = useI18n();
</script>

<style lang="scss">
#event-ai-messages .event-ai-file-proposal {
	margin-top: 6px;
	padding: 4px;
	border: var(--tab-item-border);
	border-radius: 2px;
	background-color: var(--input-background);
}

#event-ai-messages .event-ai-file-title {
	font-size: 11px;
	line-height: 16px;
	color: var(--text-color-unit);
}

#event-ai-messages .event-ai-file-row {
	font-size: 12px;
	line-height: 16px;
}

#event-ai-messages .event-ai-file-action {
	color: var(--text-color);
	font-family: var(--font-family-mono);
}

#event-ai-messages .event-ai-file-apply {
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

#event-ai-messages .event-ai-file-apply:hover {
	background-color: var(--tab-item-background-hover);
}
</style>
