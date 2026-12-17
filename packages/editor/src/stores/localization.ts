import { defineStore } from 'pinia';
import { Localization } from '@app/local/local-window.ts';
import type { EditorProjectShape } from './editor';
import { reactive, shallowRef } from 'vue';
import { pinia } from './pinia';
import type { LocalizationItem, LocalizationTarget } from '@app/local/local-window.ts';
import type { History } from '@app/tools/history.ts';

type LocalizationItemShape = {
	id?: string;
	name: string;
	class?: string;
	expanded?: boolean;
	children?: LocalizationItemShape[];
	contents?: Record<string, string>;
};

export const localizationStateKeys = [
	'state',
	'strings',
	'target',
	'data',
	'languages',
	'history',
	'changed'
] as const;

export const useLocalizationStore = defineStore('localization', () => {
	const state = shallowRef<string>('closed');
	const strings = shallowRef<Record<string, string>>({});
	const target = shallowRef<LocalizationTarget | null>(null);
	const data = shallowRef<LocalizationItem[] | null>(null);
	const languages = shallowRef<string[] | null>(null);
	const history = shallowRef<History | null>(null);
	const changed = shallowRef<boolean>(false);
	const panelItem = shallowRef<LocalizationItem | null>(null);
	const panelLanguages = shallowRef<string[]>([]);
	const panelContents = reactive<Record<string, string>>({});

	function initialize() {
		Localization?.initialize?.();
	}

	function open(target?: { input?: (id: string) => void }) {
		Localization?.open?.(target);
	}

	function close() {
		Localization?.close?.();
	}

	function undo() {
		Localization?.undo?.();
	}

	function redo() {
		Localization?.redo?.();
	}

	function createId() {
		return Localization?.createId?.();
	}

	function register(item: LocalizationItemShape) {
		Localization?.register?.(item);
	}

	function unregister(item: LocalizationItemShape) {
		Localization?.unregister?.(item);
	}

	function openContentPanel(item: LocalizationItemShape) {
		Localization?.openContentPanel?.(item);
	}

	function closeContentPanel() {
		Localization?.closeContentPanel?.();
	}

	function confirm(event?: Event) {
		Localization?.confirm?.(event);
	}

	function apply(event?: Event) {
		Localization?.apply?.(event);
	}

	function toExcel(event?: Event) {
		Localization?.toExcel?.(event);
	}

	function saveToProject(project: EditorProjectShape) {
		Localization?.saveToProject?.(project);
	}

	function loadFromProject(project: EditorProjectShape) {
		Localization?.loadFromProject?.(project);
	}

	return {
		state,
		strings,
		target,
		data,
		languages,
		history,
		changed,
		panelItem,
		panelLanguages,
		panelContents,
		initialize,
		open,
		close,
		undo,
		redo,
		createId,
		register,
		unregister,
		openContentPanel,
		closeContentPanel,
		confirm,
		apply,
		toExcel,
		saveToProject,
		loadFromProject
	};
});

export function getLocalizationStore() {
	return useLocalizationStore(pinia);
}
