<template>
	<WindowFrame id="updater" no-buttons>
		<template #title
			><TitleBar
				>{{ t('components.updater.title') }}
				<div class="close" /></TitleBar
		></template>

		<div class="box" id="updater-content">
			<div class="text updater-current">
				{{ t('components.updater.current-version', { version: state.currentVersion }) }}
			</div>
			<div class="text updater-status">{{ statusText }}</div>

			<div v-if="state.phase === 'downloading'" class="box updater-progress">
				<div class="updater-progress-bar" :style="{ width: `${percent}%` }"></div>
			</div>
			<div v-if="state.phase === 'downloading'" class="text updater-transfer">
				{{ transferText }}
			</div>

			<pre v-if="state.releaseNotes" class="text updater-notes">{{ state.releaseNotes }}</pre>

			<div class="box updater-actions">
				<button v-if="canCheck" id="updater-check" class="button" @click="onCheck">
					{{ t('components.updater.check') }}
				</button>
				<button
					v-if="state.phase === 'available'"
					id="updater-download"
					class="button"
					@click="onDownload"
				>
					{{ t('components.updater.download') }}
				</button>
				<button
					v-if="state.phase === 'downloaded'"
					id="updater-install"
					class="button"
					@click="onInstall"
				>
					{{ t('components.updater.install') }}
				</button>
			</div>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import {
	checkForUpdates,
	downloadUpdate,
	initializeAutoUpdate,
	installUpdate,
	updaterState
} from '@app/services/updater/auto-update';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';

const { t } = useI18n();

const state = updaterState;

const percent = computed(() => Math.round(state.percent));

const speedText = computed(() => `${(state.bytesPerSecond / 1024 / 1024).toFixed(2)} MB/s`);
const sizeText = computed(() => `${(state.total / 1024 / 1024).toFixed(1)} MB`);

const transferText = computed(() =>
	t('components.updater.transfer', {
		percent,
		speed: speedText.value,
		size: sizeText.value
	})
);

const statusText = computed(() => {
	switch (state.phase) {
		case 'disabled':
			return state.disabledReason === 'development'
				? t('components.updater.disabled-development')
				: t('components.updater.disabled-platform');
		case 'checking':
			return t('components.updater.checking');
		case 'available':
			return t('components.updater.available', { version: state.version ?? '' });
		case 'downloading':
			return t('components.updater.downloading');
		case 'downloaded':
			return t('components.updater.downloaded', { version: state.version ?? '' });
		case 'up-to-date':
			return t('components.updater.up-to-date');
		case 'error':
			return `${t('components.updater.error')}: ${state.error ?? ''}`;
		default:
			return t('components.updater.idle');
	}
});

const canCheck = computed(
	() =>
		state.phase !== 'disabled' &&
		state.phase !== 'checking' &&
		state.phase !== 'downloading' &&
		state.phase !== 'downloaded'
);

const onCheck = () => {
	void checkForUpdates();
};

const onDownload = () => {
	void downloadUpdate();
};

const onInstall = () => {
	void installUpdate();
};

onMounted(() => {
	initializeAutoUpdate();
});
</script>

<style lang="scss">
#updater {
	width: 460px;
	height: 300px;
}

#updater-content {
	position: absolute;
	top: 40px;
	right: 20px;
	bottom: 20px;
	left: 20px;
}

#updater .updater-current {
	margin-bottom: 8px;
}

#updater .updater-status {
	margin-bottom: 12px;
	white-space: pre-wrap;
}

#updater .updater-progress {
	height: 10px;
	margin-bottom: 8px;
	overflow: hidden;
	background: var(--input-background);
	border: var(--input-border);
}

#updater .updater-progress-bar {
	height: 100%;
	background: var(--selected-background);
	transition: width 0.2s;
}

#updater .updater-transfer {
	margin-bottom: 12px;
}

#updater .updater-notes {
	max-height: 110px;
	margin: 0 0 12px;
	overflow: auto;
	white-space: pre-wrap;
}

#updater .updater-actions {
	position: absolute;
	right: 0;
	bottom: 0;
	display: flex;
	gap: 8px;
}
</style>
