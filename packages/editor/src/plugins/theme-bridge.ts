import type { Disposable, ThemeContribution } from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';
import { getTitleStore } from '@app/stores/title';

export interface PluginThemeEntry {
	readonly id: string;
	readonly title: string;
	readonly kind: 'light' | 'dark' | undefined;
	readonly tokens: Record<string, string>;
}

const STORAGE_KEY = 'yami.plugins.v1.theme';
const entries = new Map<string, PluginThemeEntry>();
const listeners = new Set<() => void>();
let subscription: Disposable | null = null;
let activeId: string | null = null;
let applying = false;
let bound = false;
let overrideNames: string[] = [];

function storageGet(): string | null {
	try {
		return window.localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

function storageSet(value: string | null): void {
	try {
		if (value === null) window.localStorage.removeItem(STORAGE_KEY);
		else window.localStorage.setItem(STORAGE_KEY, value);
	} catch {
		// localStorage 不可用时仅会话内生效
	}
}

export function subscribeThemes(listener: () => void): Disposable {
	listeners.add(listener);
	return {
		dispose: () => {
			listeners.delete(listener);
		}
	};
}

function notify(): void {
	for (const listener of Array.from(listeners)) {
		try {
			listener();
		} catch (error) {
			console.error('[yami] theme listener failed:', error);
		}
	}
}

function clearOverrides(): void {
	for (const name of overrideNames) document.documentElement.style.removeProperty(name);
	overrideNames = [];
}

function setOverrides(tokens: Record<string, string>): void {
	clearOverrides();
	for (const [rawName, value] of Object.entries(tokens)) {
		if (typeof value !== 'string') continue;
		const name = rawName.startsWith('--') ? rawName : `--${rawName}`;
		if (!/^--[a-zA-Z0-9-]+$/.test(name)) continue;
		document.documentElement.style.setProperty(name, value);
		overrideNames.push(name);
	}
}

function setBaseKind(kind: 'light' | 'dark'): void {
	const root = document.documentElement;
	if (kind === 'dark') root.classList.add('dark');
	else root.classList.remove('dark');
	getTitleStore().theme = kind;
	window.dispatchEvent(new Event('themechange'));
}

function applyEntry(entry: PluginThemeEntry): void {
	applying = true;
	try {
		if (entry.kind === 'light' || entry.kind === 'dark') setBaseKind(entry.kind);
	} finally {
		applying = false;
	}
	setOverrides(entry.tokens);
	activeId = entry.id;
	storageSet(entry.id);
	notify();
}

function deactivatePluginTheme(): void {
	if (activeId === null && overrideNames.length === 0) return;
	activeId = null;
	storageSet(null);
	clearOverrides();
	notify();
}

export function applyPluginTheme(id: string | null): boolean {
	if (id === null) {
		deactivatePluginTheme();
		return true;
	}
	const entry = entries.get(id);
	if (!entry) return false;
	applyEntry(entry);
	return true;
}

function rebuild(host: PluginHost): void {
	entries.clear();
	for (const record of host.registry.list('themes')) {
		const theme: ThemeContribution = record.contribution;
		entries.set(record.id, {
			id: record.id,
			title: theme.title ?? record.id,
			kind: theme.kind,
			tokens: theme.tokens ?? {}
		});
	}
	if (activeId !== null) {
		const current = entries.get(activeId);
		if (current) applyEntry(current);
		else deactivatePluginTheme();
	}
	notify();
}

export function attachThemeBridge(host: PluginHost): void {
	if (!bound) {
		bound = true;
		activeId = storageGet();
		window.addEventListener('themechange', () => {
			if (applying) return;
			if (activeId === null && overrideNames.length === 0) return;
			activeId = null;
			storageSet(null);
			clearOverrides();
			notify();
		});
	}
	subscription?.dispose();
	subscription = host.registry.subscribe(() => rebuild(host));
	rebuild(host);
}

export function getPluginThemeEntries(): readonly PluginThemeEntry[] {
	return Array.from(entries.values());
}

export function getActivePluginThemeId(): string | null {
	return activeId;
}
