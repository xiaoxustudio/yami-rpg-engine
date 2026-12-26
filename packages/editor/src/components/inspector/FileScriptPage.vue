<template>
	<DetailBox open>
		<DetailSummary>{{
			t('components.fileScript-info-grid.label') || 'File Info'
		}}</DetailSummary>
		<div class="detail-grid" id="fileScript-info-grid">
			<div class="text">{{ t('components.fileScript-name.label') || 'Name' }}</div>
			<div class="text" id="fileScript-name" v-tip="t('components.fileScript-name.tip')">
				{{ form.name }}
			</div>
			<div class="text">{{ t('components.fileScript-size.label') || 'Size' }}</div>
			<div class="text" id="fileScript-size" v-tip="t('components.fileScript-size.tip')">
				{{ form.size }}
			</div>
		</div>
	</DetailBox>
	<DetailBox open>
		<DetailSummary>{{ t('components.fileScript-overview.label') || 'Overview' }}</DetailSummary>
		<div class="box" id="fileScript-overview">
			<PluginOverview :meta="overviewMeta" detailed />
		</div>
	</DetailBox>
</template>

<script setup lang="ts">
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { onMounted, ref, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFileScriptPage } from '@app/composables/useFileScriptPage';
import { useEventListener } from '@app/composables/useEventListener';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import { Inspector } from '@app/inspector/inspector.ts';
import type { RuntimeMetaShape } from '@app/plugins/runtime-meta';
import { lookupRuntimeMeta } from '@app/plugins/runtime-meta';
import PluginOverview from '@app/components/tools/PluginOverview.vue';

const { t } = useI18n();

const { form, sync } = useFileScriptPage();

const overviewMeta = ref<RuntimeMetaShape | null>(null);

const syncOverview = (): void => {
	const guid = Inspector.fileScript?.meta?.guid;
	overviewMeta.value = guid ? (lookupRuntimeMeta(guid) ?? null) : null;
};

const localizeHandler = ref<((event: Event) => void) | null>(null);
const localizeEnabled = ref(false);

useEventListener(window, 'localize', (event) => localizeHandler.value?.(event), {
	enabled: localizeEnabled
});

onMounted(() => {
	const fileScript = Inspector.fileScript;
	if (fileScript) {
		fileScript.refreshOverview = syncOverview;
		const onLocalize = fileScript.windowLocalize;
		localizeHandler.value = onLocalize;
		localizeEnabled.value = true;
	}
	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.fileScript.provide(bridgeApi);
	onUnmounted(() => {
		if (fileScript?.refreshOverview === syncOverview) fileScript.refreshOverview = null;
		inspectorPageSync.fileScript.reset(bridgeApi);
	});
	sync();
});
</script>

<style lang="scss">
#fileScript-overview {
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
</style>
