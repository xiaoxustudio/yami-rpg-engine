import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getAiConfig } from '@app/services/ai/config.ts';
import { getEditorStore } from './editor';
import { pinia } from './pinia';

export const useAssistantUiStore = defineStore('assistant-ui', () => {
	const open = ref(false);
	const keepBall = ref(true);

	function syncKeepBall(): void {
		keepBall.value = getAiConfig().keepFloatingBall;
	}

	function openPanel(): void {
		if (getEditorStore().state !== 'open') return;
		open.value = true;
		syncKeepBall();
	}

	function closePanel(): void {
		open.value = false;
		syncKeepBall();
	}

	function togglePanel(): void {
		if (open.value) closePanel();
		else openPanel();
	}

	function resetForProject(projectOpen: boolean): void {
		open.value = false;
		if (projectOpen) syncKeepBall();
	}

	return {
		open,
		keepBall,
		openPanel,
		closePanel,
		togglePanel,
		resetForProject,
		syncKeepBall
	};
});

export function getAssistantUiStore() {
	return useAssistantUiStore(pinia);
}
