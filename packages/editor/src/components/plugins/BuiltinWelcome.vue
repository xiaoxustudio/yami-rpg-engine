<template>
	<div class="builtin-welcome">
		<div class="builtin-welcome-card">
			<div class="builtin-welcome-title">{{ t('components.extensions.welcome-title') }}</div>
			<p class="builtin-welcome-body">{{ t('components.extensions.welcome-body') }}</p>
			<dl class="builtin-welcome-meta">
				<dt>{{ t('components.extensions.welcome-api') }}</dt>
				<dd>{{ info?.pluginApi ?? '-' }}</dd>
				<dt>{{ t('components.extensions.welcome-core') }}</dt>
				<dd>{{ info?.core ?? '-' }} / {{ info?.editor ?? '-' }}</dd>
			</dl>
			<div class="builtin-welcome-actions">
				<button
					type="button"
					class="builtin-welcome-button"
					:disabled="!canRun"
					@click="onRun"
				>
					{{ t('components.extensions.welcome-run') }}
				</button>
				<button type="button" class="builtin-welcome-button" @click="onOpenPlugins">
					{{ t('components.extensions.welcome-project-plugins') }}
				</button>
			</div>
			<pre v-if="output" class="builtin-welcome-output">{{ output }}</pre>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Toast } from '@app/components/toast';
import { builtinBridge } from '@app/plugins/builtin-bridge';
import { Window } from '@app/tools/window-object.ts';

const { t } = useI18n();
const info = computed(() => builtinBridge.info);
const canRun = computed(() => typeof builtinBridge.runDemoCommand === 'function');
const output = ref('');

async function onRun(): Promise<void> {
	const run = builtinBridge.runDemoCommand;
	if (!run) return;
	try {
		const result = await run();
		output.value = JSON.stringify(result, null, 2);
	} catch (error) {
		Toast.error(error instanceof Error ? error.message : String(error));
	}
}

function onOpenPlugins(): void {
	Window.openWith!('extensions');
}
</script>

<style lang="scss" scoped>
.builtin-welcome {
	box-sizing: border-box;
	height: 100%;
	overflow: auto;
	padding: 16px;
	font-size: 13px;
	color: var(--ym-color-text, #ddd);

	.builtin-welcome-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
		max-width: 560px;
		padding: 16px;
		border: 1px solid var(--ym-color-border, #444);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-surface, #222);
	}

	.builtin-welcome-title {
		font-size: 16px;
		font-weight: 600;
	}

	.builtin-welcome-body {
		margin: 0;
		line-height: 1.6;
		color: var(--ym-color-text-unit, #aaa);
	}

	.builtin-welcome-meta {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 4px 12px;
		margin: 0;

		dt {
			color: var(--ym-color-text-unit, #aaa);
		}

		dd {
			margin: 0;
			font-family: var(--ym-font-mono, monospace);
		}
	}

	.builtin-welcome-actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}

	.builtin-welcome-button {
		position: static;
		width: auto;
		height: auto;
		padding: 4px 10px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-input-bg, #333);
		color: var(--ym-color-text, #ddd);
		font-size: 13px;
		cursor: pointer;

		&:hover:not(:disabled) {
			background-color: var(--ym-color-surface-hover, #333);
		}

		&:disabled {
			opacity: 0.5;
			cursor: default;
		}
	}

	.builtin-welcome-output {
		margin: 0;
		padding: 8px;
		overflow: auto;
		border-radius: var(--ym-radius-md, 4px);
		background-color: var(--ym-color-code-bg, rgba(0, 0, 0, 0.25));
		font-family: var(--ym-font-mono, monospace);
		font-size: 12px;
		white-space: pre-wrap;
	}
}
</style>
