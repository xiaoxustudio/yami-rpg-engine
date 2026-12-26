<template>
	<div v-if="entries.length > 0" id="yami-status-bar" class="yami-status-bar" role="status">
		<div class="yami-status-bar-group">
			<template v-for="entry in leftEntries" :key="entry.id">
				<PluginComponentHost
					v-if="entry.component !== undefined"
					:component="entry.component"
					class="yami-status-bar-component"
				/>
				<button
					v-else
					type="button"
					class="yami-status-bar-item"
					:title="entry.tooltip ?? entry.text ?? entry.id"
					:disabled="!entry.command"
					@click="onClick(entry)"
				>
					<PluginIcon
						v-if="hasIcon(entry)"
						:icon-id="entry.icon ?? ''"
						class="yami-status-bar-icon"
					/>
					<span v-if="entry.text">{{ entry.text }}</span>
					<span v-else-if="!hasIcon(entry)">{{ entry.id }}</span>
				</button>
			</template>
		</div>
		<div class="yami-status-bar-group right">
			<template v-for="entry in rightEntries" :key="entry.id">
				<PluginComponentHost
					v-if="entry.component !== undefined"
					:component="entry.component"
					class="yami-status-bar-component"
				/>
				<button
					v-else
					type="button"
					class="yami-status-bar-item"
					:title="entry.tooltip ?? entry.text ?? entry.id"
					:disabled="!entry.command"
					@click="onClick(entry)"
				>
					<PluginIcon
						v-if="hasIcon(entry)"
						:icon-id="entry.icon ?? ''"
						class="yami-status-bar-icon"
					/>
					<span v-if="entry.text">{{ entry.text }}</span>
					<span v-else-if="!hasIcon(entry)">{{ entry.id }}</span>
				</button>
			</template>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue';
import PluginComponentHost from '@app/components/plugins/PluginComponentHost.vue';
import PluginIcon from '@app/components/plugins/PluginIcon.vue';
import { resolvePluginIcon } from '@app/plugins/icon-bridge';
import { statusBarState, type StatusBarEntry } from '@app/plugins/status-bridge';

const entries = computed(() => statusBarState.entries);
const leftEntries = computed(() => entries.value.filter((entry) => entry.position !== 'right'));
const rightEntries = computed(() => entries.value.filter((entry) => entry.position === 'right'));

let hostTimer: number | null = null;
let unmounted = false;

function hasIcon(entry: StatusBarEntry): boolean {
	return Boolean(entry.icon && resolvePluginIcon(entry.icon));
}

function onClick(entry: StatusBarEntry): void {
	const command = entry.command;
	if (!command) return;
	void import('@app/plugins/menu-bridge')
		.then((module) => module.runPluginCommand(command))
		.catch(() => undefined);
}

async function attachHost(): Promise<void> {
	try {
		const { ensureEditorPluginHost } = await import('@app/plugins/editor-plugin-host');
		const host = await ensureEditorPluginHost();
		if (unmounted) return;
		const { attachStatusBarBridge } = await import('@app/plugins/status-bridge');
		attachStatusBarBridge(host);
	} catch (error) {
		console.warn('[yami] status bar bridge failed to attach:', error);
	}
}

const onHostReady = (): void => {
	void attachHost();
};

onMounted(() => {
	window.addEventListener('yami:plugin-host-ready', onHostReady);
	hostTimer = window.setTimeout(() => {
		hostTimer = null;
		void attachHost();
	}, 1200);
});

onBeforeUnmount(() => {
	unmounted = true;
	window.removeEventListener('yami:plugin-host-ready', onHostReady);
	if (hostTimer !== null) {
		window.clearTimeout(hostTimer);
		hostTimer = null;
	}
});

watch(
	() => entries.value.length,
	(count) => {
		document.documentElement.classList.toggle('yami-has-statusbar', count > 0);
	},
	{ immediate: true }
);
</script>

<style lang="scss">
:root[class~='yami-has-statusbar'] #workspace-page-manager {
	bottom: 22px;
}

#yami-status-bar {
	display: flex;
	position: fixed;
	left: 0;
	right: 0;
	bottom: 0;
	z-index: 900;
	box-sizing: border-box;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	padding: 0 8px;
	height: 22px;
	background-color: var(--window-background, #202020);
	border-top: 1px solid var(--ym-color-border, #444);
	font-size: 11px;
	color: var(--ym-color-text-unit, #999);
	user-select: none;

	.yami-status-bar-group {
		display: flex;
		flex: 1 1 auto;
		align-items: center;
		gap: 6px;
		min-width: 0;
		overflow: hidden;

		&.right {
			flex: 0 1 auto;
			justify-content: flex-end;
		}
	}

	button {
		position: static;
		width: auto;
		height: auto;
		font-family: inherit;
	}

	.yami-status-bar-item {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0 6px;
		height: 18px;
		border: 0;
		border-radius: 3px;
		background: transparent;
		color: inherit;
		font-size: 11px;
		line-height: 18px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: pointer;

		&:hover:not(:disabled) {
			background-color: var(--ym-color-surface-hover, #2a2a2a);
			color: var(--ym-color-text, #ddd);
		}

		&:disabled {
			cursor: default;
		}
	}

	.yami-status-bar-component {
		display: inline-flex;
		align-items: center;
	}
}

[class~='plugin-component-error'] {
	color: var(--ym-color-text-error, #e05a4d);
	font-size: 11px;
}
</style>
