import { reactive } from 'vue';
import type { CoreInfo, ProjectSummary } from '@yami/plugin-sdk';

export interface DemoSettings {
	greeting?: string;
	repeat?: number;
	loud?: boolean;
	style?: string;
}

export interface DemoLabels {
	greet: string;
	refresh: string;
	noProject: string;
	loading: string;
}

export interface DemoState {
	info: CoreInfo | null;
	summary: ProjectSummary | null;
	settings: DemoSettings;
	message: string;
	labels: DemoLabels;
	refresh: (() => void) | null;
	greet: (() => Promise<unknown>) | null;
}

function emptyLabels(): DemoLabels {
	return {
		greet: 'Greet',
		refresh: 'Refresh',
		noProject: 'No project open',
		loading: 'Activating plugin…'
	};
}

export const demoState = reactive<DemoState>({
	info: null,
	summary: null,
	settings: {},
	message: '',
	labels: emptyLabels(),
	refresh: null,
	greet: null
});

export function resetDemoState(): void {
	demoState.info = null;
	demoState.summary = null;
	demoState.settings = {};
	demoState.message = '';
	demoState.labels = emptyLabels();
	demoState.refresh = null;
	demoState.greet = null;
}
