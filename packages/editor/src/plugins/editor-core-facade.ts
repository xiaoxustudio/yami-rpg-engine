import {
	PLUGIN_API_VERSION,
	type CapabilityGuard,
	type CoreFacade,
	type PluginInfo,
	type ProjectSummary
} from '@open-yami/plugin-sdk';
import { Editor } from '@app/services/project/editor.ts';

declare const __YAMI_EDITOR_VERSION__: string | undefined;

export const EDITOR_HOST_VERSION =
	typeof __YAMI_EDITOR_VERSION__ === 'string' ? __YAMI_EDITOR_VERSION__ : '0.0.0';
export const CORE_HOST_VERSION = '1.0.0';

function baseName(file: string): string {
	const normalized = file.replace(/\\/g, '/');
	const trimmed = normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
	return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

export function currentProjectSummary(): ProjectSummary {
	const config = Editor.config;
	const project = config && typeof config.project === 'string' ? config.project : '';
	const template = Editor.project?.template;
	return {
		open: Editor.state === 'open',
		name: project ? baseName(project) : '',
		path: project,
		template: typeof template === 'string' ? template : undefined
	};
}

export function createEditorCoreFacade(info: PluginInfo, guard: CapabilityGuard): CoreFacade {
	void info;
	return {
		info: {
			editor: EDITOR_HOST_VERSION,
			core: CORE_HOST_VERSION,
			pluginApi: PLUGIN_API_VERSION
		},
		project: {
			summary() {
				guard.require('project:read', 'project.summary()');
				return currentProjectSummary();
			}
		}
	};
}
