<template>
	<WindowFrame id="resource" no-buttons>
		<template #title
			><TitleBar> <div class="close"></div> </TitleBar
		></template>

		<div
			class="box"
			:class="{ 'resource-drop-active': dragging }"
			style="display: flex; flex-direction: column; height: 100%"
			@dragover.prevent="dragging = true"
			@dragleave="onDragLeave"
			@drop.prevent="onDrop"
		>
			<div
				class="box"
				id="resource-node-info"
				style="
					padding: 12px;
					margin: 10px;
					background: var(--panel-background);
					border: 1px solid var(--border-color);
					border-radius: 4px;
					flex-shrink: 0;
				"
			>
				<div
					id="resource-current-node"
					style="
						font-size: 13px;
						line-height: 1.8;
						color: var(--text-color);
						margin-bottom: 4px;
					"
				>
					{{ resource.nodeText }}
				</div>
				<div
					id="resource-node-ping"
					:style="{
						fontSize: '13px',
						lineHeight: 1.8,
						color: resource.pingColor
					}"
				>
					{{ resource.pingText }}
				</div>
			</div>
			<div class="box" id="resource-content" style="flex: 1; overflow: auto">
				<div class="text" id="resource-drop-hint">
					{{ t('confirmation.resource-drop-hint') }}
				</div>
				<ResourceList
					:rows="resource.rows"
					@download="onDownload"
					@pause="onPause"
					@remove="onRemove"
				/>
			</div>
			<div class="grid-box" style="flex-shrink: 0">
				<button id="resource-check-version" @click="onCheckVersion">
					{{ t('confirmation.resource-check-version') }}
				</button>
				<button id="resource-open-dir" @click="onOpenDir">
					{{ t('confirmation.resource-open-dir') }}
				</button>
			</div>
		</div>
	</WindowFrame>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ref } from 'vue';
import WindowFrame from '@app/components/common/WindowFrame.vue';
import TitleBar from '@app/components/common/TitleBar.vue';
import ResourceList from './resource/ResourceList.vue';
import { Resources } from '@app/module/resource';
import { getResourceStore } from '@app/stores/resource';
import { YamiIpc } from '@app/services/ipc/bridge';

const { t } = useI18n();
const resource = getResourceStore();
const dragging = ref(false);

const onDragLeave = (event: DragEvent): void => {
	const current = event.currentTarget as HTMLElement | null;
	if (current && event.relatedTarget instanceof Node && current.contains(event.relatedTarget)) {
		return;
	}
	dragging.value = false;
};

const onDrop = async (event: DragEvent): Promise<void> => {
	dragging.value = false;
	const files = Array.from(event.dataTransfer?.files ?? []);
	const paths = files
		.map((file) => YamiIpc.files.getPathForFile(file))
		.filter((path): path is string => path.length > 0);
	if (paths.length > 0) await Resources.installLocal(paths);
};

const onDownload = (key: string): void => Resources.download(key);
const onPause = (key: string): void => Resources.pause(key);
const onRemove = (key: string): void => Resources.remove(key);
const onCheckVersion = (): void => void Resources.checkVersion();
const onOpenDir = (): void => Resources.openDir();
</script>

<style lang="scss">
#resource {
	width: 520px;
	height: 700px;
}

#resource-drop-hint {
	padding: 6px 10px;
	margin: 4px 0;
	font-size: 12px;
	color: var(--text-color-weak);
	text-align: center;
	border: 1px dashed var(--border-color);
	border-radius: 4px;
}

#resource-content:has(> #resource-drop-hint) {
	background: transparent;
}

#resource .resource-drop-active {
	outline: 2px dashed var(--selected-background);
	outline-offset: -4px;
}

#resource-check-version {
	right: 108px;
	bottom: 10px;
}

#resource-open-dir {
	right: 10px;
	bottom: 10px;
}
</style>
