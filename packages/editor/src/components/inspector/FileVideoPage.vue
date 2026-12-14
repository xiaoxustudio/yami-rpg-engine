<template>
	<DetailBox open>
		<DetailSummary>{{
			t('components.fileVideo-info-grid.label') || 'File Info'
		}}</DetailSummary>
		<div class="detail-grid" id="fileVideo-info-grid">
			<div class="text">{{ t('components.fileVideo-name.label') || 'Name' }}</div>
			<div class="text" id="fileVideo-name" v-tip="t('components.fileVideo-name.tip')">
				{{ form.name }}
			</div>
			<div class="text">{{ t('components.fileVideo-size.label') || 'Size' }}</div>
			<div class="text" id="fileVideo-size" v-tip="t('components.fileVideo-size.tip')">
				{{ form.size }}
			</div>
			<div class="text">{{ t('components.fileVideo-duration.label') || 'Duration' }}</div>
			<div
				class="text"
				id="fileVideo-duration"
				v-tip="t('components.fileVideo-duration.tip')"
			>
				{{ form.duration }}
			</div>
			<div class="text">{{ t('components.fileVideo-resolution.label') || 'Resolution' }}</div>
			<div
				class="text"
				id="fileVideo-resolution"
				v-tip="t('components.fileVideo-resolution.tip')"
			>
				{{ form.resolution }}
			</div>
			<div class="text">{{ t('components.fileVideo-bitrate.label') || 'Bitrate' }}</div>
			<div class="text" id="fileVideo-bitrate" v-tip="t('components.fileVideo-bitrate.tip')">
				{{ form.bitrate }}
			</div>
		</div>
	</DetailBox>
	<DetailBox id="fileVideo-video-detail" open>
		<DetailSummary>{{ t('components.fileVideo-video.label') || 'Player' }}</DetailSummary>
		<video id="fileVideo-video" ref="elVideo" :controls="true"></video>
	</DetailBox>
</template>

<script setup lang="ts">
import { inspectorPageSync, type PageSyncApi } from '@app/composables/inspector-page-sync';
import { onMounted, ref, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFileVideoPage } from '@app/composables/useFileVideoPage';
import { useEventListener } from '@app/composables/useEventListener';
import { Inspector } from '@app/inspector/inspector.ts';
import DetailBox from '@app/components/common/DetailBox.vue';
import DetailSummary from '@app/components/common/DetailSummary.vue';

const { t } = useI18n();

const { form, sync, windowError } = useFileVideoPage();

const elVideo = ref<HTMLVideoElement | null>(null);

useEventListener(window, 'error', windowError);

onMounted(() => {
	const fileVideo = Inspector.fileVideo;
	if (fileVideo) {
		fileVideo.video = elVideo.value;
	}
	const bridgeApi: PageSyncApi = { sync };
	inspectorPageSync.fileVideo.provide(bridgeApi);
	onUnmounted(() => inspectorPageSync.fileVideo.reset(bridgeApi));
	sync();
});
</script>

<style lang="scss">
#fileVideo-video-detail {
	flex-grow: 1;
}

#fileVideo-video {
	display: block;
	position: relative;
	width: 100%;
	height: calc(100% - 22px);
}
</style>
