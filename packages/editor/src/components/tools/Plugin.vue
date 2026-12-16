<template>
	<WindowFrame id="plugin" :ref="bind('root')" show-apply @apply="onApply" @confirm="onConfirm">
		<template #title
			><TitleBar
				>{{ t('components.plugin.title') }}
				<div class="close"></div></TitleBar
		></template>

		<div class="field-set input pad" id="plugin-list-fieldset">
			<div class="legend">{{ t('components.plugin-list.label') }}</div>
			<TreeList
				id="plugin-list"
				:ref="bind('list')"
				padded
				:node-extras="nodeExtras"
				:node-icon-renderer="nodeIconRenderer"
				@select="onListSelect"
				@popup="onListPopup"
				@open="onListOpen"
				@change="onListChange"
			/>
		</div>
		<div class="box" id="plugin-inspector">
			<DetailBox id="plugin-overview-detail" :ref="bind('overviewDetail')" open>
				<DetailSummary>{{ t('components.plugin-overview.label') }}</DetailSummary>
				<div class="box" id="plugin-overview" :ref="bind('overview')">
					<PluginOverview :meta="overviewMeta" :detailed="overviewDetailed" />
				</div>
			</DetailBox>
			<ParameterPane id="plugin-parameter-pane" :ref="bindParameterPane">
				<DetailBox id="plugin-parameter-detail" open>
					<DetailSummary>{{ t('components.plugin-parameter-grid.label') }}</DetailSummary>
					<div class="detail-grid" id="plugin-parameter-grid" />
				</DetailBox>
			</ParameterPane>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { h, onMounted, ref, shallowRef, type VNode, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { pluginNodes } from '@app/composables/tool-window-nodes';
import { File } from '@app/file/file-system-core.ts';
import { getBrowserStore } from '@app/stores/browser';
import { PluginManager } from '@app/plugin/plugin.ts';
import type { ParameterPaneApiHost, PluginMetaShape } from '@app/plugin/plugin.ts';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import ParameterPane from '@app/components/common/ParameterPane.vue';
import TreeList from '@app/components/common/TreeList.vue';
import PluginOverview from '@app/components/tools/PluginOverview.vue';

const { bind, dispose } = pluginNodes.scoped();
const parameterPaneRef = ref<InstanceType<typeof ParameterPane> | null>(null);

const bindParameterPane = (target: unknown): void => {
	parameterPaneRef.value = target as InstanceType<typeof ParameterPane> | null;
	bind('parameterPane')(target);
};

const registerParameterPane = (): void => {
	const api = parameterPaneRef.value;
	if (!api) return;
	PluginManager.parameterPaneApi = api as unknown as ParameterPaneApiHost;
	if (PluginManager.list) api.bind(PluginManager.list as never);
};
onUnmounted(() => {
	if (PluginManager.parameterPaneApi === (parameterPaneRef.value as unknown)) {
		PluginManager.parameterPaneApi = null;
	}
	if (PluginManager.refreshOverview === syncOverview) PluginManager.refreshOverview = null;
	dispose();
});

const { t } = useI18n();

const overviewMeta = shallowRef<PluginMetaShape | null>(PluginManager.meta);
const overviewDetailed = ref(PluginManager.detailed);

const syncOverview = () => {
	overviewMeta.value = PluginManager.meta;
	overviewDetailed.value = PluginManager.detailed;
};

const nodeExtras = (item: unknown, container: HTMLElement): VNode[] => {
	const node = item as { enabled?: boolean; id?: string };
	const element = container.parentNode as HTMLElement | null;
	element?.classList.add('plugin-item');
	if (node.enabled) {
		element?.classList.remove('weak');
	} else {
		element?.classList.add('weak');
	}
	return [
		h(
			'div',
			{
				class: 'box script-edit-button plugin-item-button',
				onPointerdown: (event: PointerEvent) => {
					if (event.button !== 0 || !node.id) return;
					const path = File.getPath?.(node.id) || node.id;
					if (path) getBrowserStore().openScript?.(path);
				}
			},
			'\uf044'
		)
	];
};

const nodeIconRenderer = (item: unknown): VNode[] => {
	const node = item as { class?: string };
	if (node.class === 'folder') {
		return [h('span', { class: ['node-icon', 'icon-folder'] })];
	}
	return [h('span', { class: ['node-icon', ['icon-command', 'custom']] })];
};

const onListSelect = (event: Event & { value?: unknown }) => {
	PluginManager?.listSelect?.(event);
};
const onListPopup = (event: Event & { value?: unknown }) => {
	PluginManager?.listPopup?.(event as PointerEvent & { value?: unknown });
};
const onListChange = (event: Event & { value?: unknown }) => {
	PluginManager?.listChange?.(event);
};
const onListOpen = (event: Event & { value?: unknown }) => {
	PluginManager?.listOpen?.(event);
};

const onApply = () => {
	PluginManager?.apply?.();
};

const onConfirm = () => {
	PluginManager?.confirm?.();
};

onMounted(() => {
	registerParameterPane();
	PluginManager.refreshOverview = syncOverview;
});
</script>

<style lang="scss">
#plugin {
	width: 700px;
	height: 700px;
}

#plugin-list-fieldset {
	left: 10px;
	top: 10px;
	width: 270px;
	height: 622px;
}

#plugin-inspector {
	position: absolute;
	left: 290px;
	top: 10px;
	width: 400px;
	height: 622px;
	background-color: var(--fieldset-background);
	overflow-x: hidden;
	overflow-y: auto;
}

#plugin-overview {
	display: block;
	margin: 4px;
	padding: 4px 10px;
	width: calc(100% - 8px);

	user-select: text;
	overflow: hidden;
	white-space: pre-wrap;
	text-overflow: ellipsis;
	background-color: var(--input-background);
	border-top: var(--input-border-dark);
	border-left: var(--input-border-light);
	border-right: var(--input-border-light);
	border-bottom: var(--input-border-light);
	border-radius: 2px;
}

#plugin-confirm {
	right: 206px;
	bottom: 10px;
}

#plugin-cancel {
	right: 108px;
	bottom: 10px;
}

#plugin-apply {
	right: 10px;
	bottom: 10px;
}
</style>
