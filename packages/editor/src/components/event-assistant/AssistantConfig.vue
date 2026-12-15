<template>
	<div id="event-ai-config">
		<div id="event-ai-config-title">
			{{ t('components.event-ai-config-title.content') }}
		</div>
		<label id="event-ai-config-baseurl-row" for="event-ai-config-baseurl">
			<span>{{ t('components.event-ai-config-baseurl.label') }}</span>
			<input id="event-ai-config-baseurl" v-model="form.baseUrl" type="text" />
		</label>
		<label id="event-ai-config-model-row" for="event-ai-config-model">
			<span>{{ t('components.event-ai-config-model.label') }}</span>
			<input id="event-ai-config-model" v-model="form.model" type="text" />
		</label>
		<label id="event-ai-config-key-row" for="event-ai-config-key">
			<span>{{ t('components.event-ai-config-key.label') }}</span>
			<input id="event-ai-config-key" v-model="form.apiKey" type="password" />
		</label>
		<label id="event-ai-config-maxtokens-row" for="event-ai-config-maxtokens">
			<span>{{ t('components.event-ai-config-maxtokens.label') }}</span>
			<input id="event-ai-config-maxtokens" v-model="form.maxTokens" type="number" />
		</label>
		<label id="event-ai-config-temperature-row" for="event-ai-config-temperature">
			<span>{{ t('components.event-ai-config-temperature.label') }}</span>
			<input
				id="event-ai-config-temperature"
				v-model="form.temperature"
				type="number"
				step="0.1"
			/>
		</label>
		<div id="event-ai-config-warning">
			{{ t('components.event-ai-config-warning.content') }}
		</div>
		<div id="event-ai-config-actions">
			<button id="event-ai-config-more" type="button" @click="onOpenSettings">
				{{ t('components.event-ai-config-more.content') }}
			</button>
			<button id="event-ai-config-save" type="button" @click="onSave">
				{{ t('components.event-ai-config-save.content') }}
			</button>
			<button id="event-ai-config-cancel" type="button" @click="emit('close')">
				{{ t('components.event-ai-config-cancel.content') }}
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { getAiConfig, saveAiConfig } from '@app/services/ai/config.ts';
import { openAiSettings } from '@app/services/ai/settings.ts';

const emit = defineEmits<{
	close: [];
}>();

const { t } = useI18n();
const current = getAiConfig();
const form = reactive({
	baseUrl: current.baseUrl,
	model: current.model,
	apiKey: current.apiKey,
	maxTokens: String(current.maxTokens),
	temperature: String(current.temperature)
});

function onSave(): void {
	const maxTokens = Math.trunc(Number(form.maxTokens));
	const temperature = Number(form.temperature);
	saveAiConfig({
		baseUrl: form.baseUrl.trim(),
		model: form.model.trim(),
		apiKey: form.apiKey.trim(),
		maxTokens: Number.isFinite(maxTokens) && maxTokens > 0 ? maxTokens : 1500,
		temperature: Number.isFinite(temperature) ? temperature : 0.3
	});
	emit('close');
}

function onOpenSettings(): void {
	emit('close');
	openAiSettings();
}
</script>

<style lang="scss">
#event-ai-config {
	position: absolute;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	background-color: var(--window-background);
	border: var(--fieldset-border);
	border-radius: 2px;
	padding: 8px;
	display: flex;
	flex-direction: column;
	row-gap: 4px;
	overflow-y: auto;
	z-index: 2;
}

#event-ai-config-title {
	font-weight: bold;
	font-size: 12px;
	line-height: 18px;
}

#event-ai-config label {
	display: flex;
	flex-direction: column;
	row-gap: 2px;
	font-size: 12px;
	line-height: 16px;
}

#event-ai-config input {
	height: 22px;
	box-sizing: border-box;
	padding: 0 4px;
	background-color: var(--input-background);
	color: var(--text-color);
	border: var(--fieldset-border);
	border-radius: 2px;
	font-family: inherit;
	font-size: 12px;
}

#event-ai-config-warning {
	font-size: 11px;
	line-height: 15px;
	color: var(--text-color-unit);
}

#event-ai-config-actions {
	display: flex;
	justify-content: flex-end;
	column-gap: 4px;
	margin-top: auto;
	padding-top: 4px;
}

#event-ai-config-save,
#event-ai-config-cancel,
#event-ai-config-more {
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

#event-ai-config-more {
	margin-right: auto;
}

#event-ai-config-save:hover,
#event-ai-config-cancel:hover,
#event-ai-config-more:hover {
	background-color: var(--tab-item-background-hover);
}
</style>
