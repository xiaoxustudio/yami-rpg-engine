<template>
	<DetailBox open>
		<DetailSummary>{{ t('components.fileFont-info-grid.label') || 'File Info' }}</DetailSummary>
		<div class="detail-grid" id="fileFont-info-grid">
			<div class="text">{{ t('components.fileFont-name.label') || 'Name' }}</div>
			<div class="text" id="fileFont-name" v-tip="t('components.fileFont-name.tip')">
				{{ form.name }}
			</div>
			<div class="text">{{ t('components.fileFont-size.label') || 'Size' }}</div>
			<div class="text" id="fileFont-size" v-tip="t('components.fileFont-size.tip')">
				{{ form.size }}
			</div>
		</div>
	</DetailBox>
	<DetailBox id="fileFont-font-detail" open>
		<DetailSummary>{{
			t('components.fileFont-font-grid.label') || 'Font Preview'
		}}</DetailSummary>
		<div class="detail-grid" id="fileFont-font-grid" :style="previewStyle">
			<TextBox id="fileFont-content" v-model="form.text" />
			<div
				class="text fileFont-preview"
				id="fileFont-12px"
				:ref="previewRef('fileFont-12px')"
			>
				{{ form.text }}
			</div>
			<div
				class="text fileFont-preview"
				id="fileFont-18px"
				:ref="previewRef('fileFont-18px')"
			>
				{{ form.text }}
			</div>
			<div
				class="text fileFont-preview"
				id="fileFont-24px"
				:ref="previewRef('fileFont-24px')"
			>
				{{ form.text }}
			</div>
			<div
				class="text fileFont-preview"
				id="fileFont-36px"
				:ref="previewRef('fileFont-36px')"
			>
				{{ form.text }}
			</div>
			<div
				class="text fileFont-preview"
				id="fileFont-48px"
				:ref="previewRef('fileFont-48px')"
			>
				{{ form.text }}
			</div>
			<div
				class="text fileFont-preview"
				id="fileFont-60px"
				:ref="previewRef('fileFont-60px')"
			>
				{{ form.text }}
			</div>
			<div
				class="text fileFont-preview"
				id="fileFont-72px"
				:ref="previewRef('fileFont-72px')"
			>
				{{ form.text }}
			</div>
		</div>
	</DetailBox>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFileFontPage } from '@app/composables/useFileFontPage';
import { inspectorPageRoots } from '@app/composables/inspector-page-nodes';
import { Inspector } from '@app/inspector/inspector.ts';
import {
	provideFileFontPageBridge,
	resetFileFontPageBridge,
	type FileFontPageBridge
} from '@app/composables/file-font-page-bridge';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';
import TextBox from '@app/components/common/TextBox.vue';

import { on } from '@app/utils/element-utils';
const { t } = useI18n();

const { form, sync } = useFileFontPage();

const previewFontSize = ref<number | null>(null);
const previewStyle = computed(() =>
	previewFontSize.value == null ? undefined : { fontSize: `${previewFontSize.value}px` }
);
const previewIds = [
	'fileFont-12px',
	'fileFont-18px',
	'fileFont-24px',
	'fileFont-36px',
	'fileFont-48px',
	'fileFont-60px',
	'fileFont-72px'
] as const;
const previews = new Map<string, HTMLElement>();
const previewRef =
	(id: string) =>
	(target: unknown): void => {
		if (target instanceof HTMLElement) {
			previews.set(id, target);
		} else {
			previews.delete(id);
		}
	};

const bridgeApi: FileFontPageBridge = {
	update: () => {
		sync();
	},
	setPreviewFontSize: (size) => {
		previewFontSize.value = size;
	}
};

onMounted(() => {
	const fileFont = Inspector.fileFont;
	if (!fileFont) return;
	fileFont.previews = previewIds
		.map((id) => previews.get(id))
		.filter((el): el is HTMLElement => el != null) as NonNullable<typeof fileFont.previews>;
	const el = inspectorPageRoots.pickHandle('fileFont');
	if (el) on(el, 'resize', fileFont.windowResize);
	provideFileFontPageBridge(bridgeApi);
	onUnmounted(() => resetFileFontPageBridge(bridgeApi));
	sync();
});
</script>

<style lang="scss">
#fileFont-font-grid {
	grid-gap: 20px;
	grid-template-columns: 1fr;
}

#fileFont-content {
	font-size: 12px;
}

#fileFont-12px {
	line-height: 1em;
	font-size: 1em;
}

#fileFont-18px {
	font-size: 1.5em;
	line-height: 1em;
}

#fileFont-24px {
	font-size: 2em;
	line-height: 1em;
}

#fileFont-36px {
	font-size: 3em;
	line-height: 1em;
}

#fileFont-48px {
	font-size: 4em;
	line-height: 1em;
}

#fileFont-60px {
	font-size: 5em;
	line-height: 1em;
}

#fileFont-72px {
	font-size: 6em;
	line-height: 1em;
}
</style>
