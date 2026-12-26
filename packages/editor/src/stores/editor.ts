import { defineStore } from 'pinia';
import { shallowRef } from 'vue';
import { pinia } from './pinia';

type EditorState = 'closed' | 'open';

export interface EditorConfigShape {
	language?: string;
	project?: string;
	projectPath?: string;
	zoom?: number;
	recent?: { path: string; date?: number }[];
	theme?: string;
	layout?: unknown;
	colors?: {
		sceneBackground?: string;
		uiBackground?: string;
		uiForeground?: string;
		animationBackground?: string;
		particleBackground?: string;
	};
	dialogs?: {
		new?: string;
		open?: string;
		deploy?: string;
		import?: string;
		export?: string;
	};
	scriptEditor?: { mode?: string; path?: string };
	assistant?: {
		ball?: { side: 'left' | 'right'; top: number };
		panel?: { left: number; top: number };
	};
	[key: string]: unknown;
}

export interface EditorProjectShape {
	version?: string;
	template?: string;
	scene?: unknown;
	uiPrefabs?: string[];
	openEvents?: Array<{
		id: string;
		name?: string;
		class?: string;
		type?: string;
		filter?: string;
	}>;
	recentTabs?: string[];
	openTabs?: string[];
	activeTab?: string;
	selector?: { view?: number };
	sprite?: { zoom?: number };
	palette?: { zoom?: number };
	particle?: { wireframe?: boolean; anchor?: boolean; speed?: number; zoom?: number };
	plugin?: { detailed?: boolean };
	[key: string]: unknown;
}

export const useEditorStore = defineStore('editor', () => {
	const config = shallowRef<EditorConfigShape | null>(null);
	const project = shallowRef<EditorProjectShape | null>(null);
	const state = shallowRef<EditorState>('closed');

	function setConfig(value: EditorConfigShape | null) {
		config.value = value;
	}

	function setProject(value: EditorProjectShape | null) {
		project.value = value;
	}

	function setState(value: EditorState) {
		state.value = value;
	}

	return { config, project, state, setConfig, setProject, setState };
});

export function getEditorStore() {
	return useEditorStore(pinia);
}
