<template>
	<WindowFrame id="commandPalette" no-buttons>
		<template #title>
			<TitleBar>
				{{ t('components.extensions.command-palette-title') }}
				<div class="close"></div>
			</TitleBar>
		</template>

		<div class="command-palette">
			<input
				ref="inputEl"
				v-model="query"
				class="command-palette-input"
				type="text"
				spellcheck="false"
				:placeholder="t('components.extensions.command-palette-placeholder')"
				@keydown="onKeydown"
			/>
			<ul v-if="filtered.length > 0" class="command-palette-list">
				<li
					v-for="(entry, index) in filtered"
					:key="entry.key"
					class="command-palette-item"
					:class="{ active: index === selectedIndex }"
					@mouseenter="selectedIndex = index"
					@click="onRun(entry)"
				>
					<div class="command-palette-item-title">
						{{ entry.title }}
					</div>
					<div class="command-palette-item-meta">
						{{ entry.id }}
						<template v-if="entry.category"> · {{ entry.category }} </template>
						· {{ pluginName(entry.pluginId) }}
					</div>
				</li>
			</ul>
			<p v-else class="command-palette-empty">
				{{ t('components.extensions.command-palette-empty') }}
			</p>
			<div class="command-palette-footer">
				<span class="command-palette-hint">
					{{ t('components.extensions.command-palette-hint') }}
				</span>
				<span v-if="running" class="command-palette-output">
					{{ t('components.extensions.command-palette-running') }}
				</span>
				<span v-else-if="output" class="command-palette-output">{{ output }}</span>
			</div>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { CommandContribution, Disposable, RuntimeCommandSchema } from '@open-yami/plugin-sdk';
import type { ContributionRecord, PluginHost, PluginRecordSnapshot } from '@open-yami/plugin-host';
import TitleBar from '@app/components/common/TitleBar.vue';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import { Toast } from '@app/components/toast';
import { ensureEditorPluginHost } from '@app/plugins/editor-plugin-host';
import { executeRuntimeCommand } from '@app/plugins/runtime-bridge';
import {
	activeRuntimeCommandGroups,
	activeRuntimeCommands,
	isEditorRuntimeCommand
} from '@app/plugins/runtime-bridge';
import { Window } from '@app/tools/window-object.ts';

type CommandRecord = ContributionRecord<CommandContribution>;

interface PaletteEntry {
	key: string;
	id: string;
	title: string;
	category: string;
	pluginId: string;
	record?: CommandRecord;
	runtimeCommand?: RuntimeCommandSchema;
}

const { t } = useI18n();
const host = shallowRef<PluginHost | null>(null);
const commands = ref<CommandRecord[]>([]);
const plugins = ref<PluginRecordSnapshot[]>([]);
const query = ref('');
const selectedIndex = ref(0);
const output = ref('');
const running = ref(false);
const inputEl = ref<HTMLInputElement | null>(null);
let registrySubscription: Disposable | null = null;
let hostSubscription: Disposable | null = null;

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function pluginName(pluginId: string): string {
	const plugin = plugins.value.find((entry) => entry.id === pluginId);
	return plugin ? plugin.displayName : pluginId;
}

function refresh(): void {
	const current = host.value;
	if (!current) return;
	commands.value = current.registry.list('commands');
	plugins.value = current.list();
}

const entries = computed<PaletteEntry[]>(() => {
	const list: PaletteEntry[] = commands.value.map((record) => ({
		key: record.id,
		id: record.id,
		title: record.contribution.title ?? record.id,
		category: record.contribution.category ?? '',
		pluginId: record.pluginId,
		record
	}));
	for (const command of activeRuntimeCommands()) {
		if (!isEditorRuntimeCommand(command)) continue;
		if (list.some((entry) => entry.id === command.id)) continue;
		const group = command.groupId
			? activeRuntimeCommandGroups().find((entry) => entry.id === command.groupId)
			: undefined;
		list.push({
			key: `runtime:${command.id}`,
			id: command.id,
			title: command.title ?? command.id,
			category: group?.title ?? 'runtime',
			pluginId: command.pluginId ?? '',
			runtimeCommand: command
		});
	}
	return list;
});

const filtered = computed<PaletteEntry[]>(() => {
	const needle = query.value.trim().toLowerCase();
	const list = entries.value;
	if (!needle) return list;
	return list.filter((entry) => {
		const haystack = `${entry.id} ${entry.title} ${entry.category} ${pluginName(entry.pluginId)}`;
		return haystack.toLowerCase().includes(needle);
	});
});

watch(filtered, () => {
	selectedIndex.value = 0;
});

async function onRun(entry: PaletteEntry): Promise<void> {
	const current = host.value;
	if (!current || running.value) return;
	running.value = true;
	output.value = '';
	try {
		const result = entry.runtimeCommand
			? await executeRuntimeCommand(current, entry.runtimeCommand)
			: await current.executeCommand(entry.id);
		output.value =
			result === undefined
				? t('components.extensions.command-done')
				: typeof result === 'string'
					? result
					: JSON.stringify(result);
	} catch (error) {
		const message = messageOf(error);
		output.value = message;
		Toast.error(message);
	} finally {
		running.value = false;
		refresh();
	}
}

function onKeydown(event: KeyboardEvent): void {
	const count = filtered.value.length;
	if (event.key === 'ArrowDown') {
		event.preventDefault();
		if (count > 0) selectedIndex.value = (selectedIndex.value + 1) % count;
	} else if (event.key === 'ArrowUp') {
		event.preventDefault();
		if (count > 0) selectedIndex.value = (selectedIndex.value - 1 + count) % count;
	} else if (event.key === 'Enter') {
		event.preventDefault();
		const entry = filtered.value[Math.min(selectedIndex.value, count - 1)];
		if (entry) void onRun(entry);
	} else if (event.key === 'Escape') {
		event.preventDefault();
		Window.close!('commandPalette');
	}
}

onMounted(() => {
	void (async () => {
		try {
			const current = await ensureEditorPluginHost();
			host.value = current;
			refresh();
			registrySubscription = current.registry.subscribe(refresh);
			hostSubscription = current.subscribe(refresh);
			await nextTick();
			inputEl.value?.focus();
		} catch (error) {
			Toast.error(messageOf(error));
		}
	})();
});

onBeforeUnmount(() => {
	registrySubscription?.dispose();
	registrySubscription = null;
	hostSubscription?.dispose();
	hostSubscription = null;
});
</script>

<style lang="scss">
#commandPalette {
	width: 580px;
	height: 440px;
}

#commandPalette .command-palette {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	font-size: 13px;
	color: var(--ym-color-text, #ddd);

	.command-palette-input {
		flex: 0 0 auto;
		box-sizing: border-box;
		margin: 10px 12px 6px;
		padding: 6px 10px;
		border: 1px solid var(--ym-color-border, #555);
		border-radius: var(--ym-radius-md, 4px);
		outline: none;
		background-color: var(--ym-color-input-bg, #1a1a1a);
		color: var(--ym-color-text, #ddd);
		font-size: 13px;

		&:focus {
			border-color: var(--ym-color-primary, #4a90d9);
		}
	}

	.command-palette-list {
		flex: 1 1 auto;
		min-height: 0;
		margin: 0;
		padding: 0 6px 6px;
		overflow-y: auto;
		list-style: none;
	}

	.command-palette-item {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 6px 8px;
		border-radius: var(--ym-radius-md, 4px);
		cursor: pointer;

		&.active,
		&:hover {
			background-color: var(--ym-color-surface-hover, #2a2a2a);
		}

		&.active {
			outline: 1px solid var(--ym-color-primary, #4a90d9);
			outline-offset: -1px;
		}
	}

	.command-palette-item-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.command-palette-item-meta {
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
		overflow-wrap: anywhere;
	}

	.command-palette-empty {
		flex: 1 1 auto;
		margin: 0;
		padding: 16px;
		color: var(--ym-color-text-unit, #999);
	}

	.command-palette-footer {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 6px 12px;
		border-top: 1px solid var(--ym-color-border, #333);
		font-size: 11px;
		color: var(--ym-color-text-unit, #999);
	}

	.command-palette-output {
		overflow: hidden;
		color: var(--ym-color-text, #ddd);
		text-overflow: ellipsis;
		white-space: nowrap;
		font-family: var(--ym-font-mono, monospace);
	}
}
</style>
