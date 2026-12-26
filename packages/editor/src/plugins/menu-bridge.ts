import type { PluginHost } from '@open-yami/plugin-host';
import type { CommandContribution, Disposable, MenuContribution } from '@open-yami/plugin-sdk';
import type { MenuItem } from '@open-yami/ui-kit';

export interface PluginMenuEntry {
	readonly id: string;
	readonly title: string;
	readonly commandId?: string;
	readonly separator?: boolean;
	readonly children?: PluginMenuEntry[];
}

const entries = new Map<string, PluginMenuEntry[]>();
const listeners = new Set<() => void>();
let hostPromise: Promise<PluginHost> | null = null;
let started = false;
let registrySubscription: Disposable | null = null;

function loadHost(): Promise<PluginHost> {
	if (!hostPromise) {
		hostPromise = import('./editor-plugin-host').then((module) =>
			module.ensureEditorPluginHost()
		);
	}
	return hostPromise;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function toEntry(
	contribution: MenuContribution,
	commands: Map<string, CommandContribution>,
	fallbackId: string
): PluginMenuEntry | null {
	if (contribution.separator === true) {
		return { id: contribution.id ?? fallbackId, title: '', separator: true };
	}
	if (Array.isArray(contribution.submenu)) {
		const children: PluginMenuEntry[] = [];
		for (const [index, child] of contribution.submenu.entries()) {
			if (!child || typeof child !== 'object') continue;
			const entry = toEntry(child, commands, `${fallbackId}:${index}`);
			if (entry) children.push(entry);
		}
		if (children.length === 0) return null;
		return {
			id: contribution.id ?? fallbackId,
			title: contribution.title ?? contribution.id ?? '',
			children
		};
	}
	if (typeof contribution.command === 'string') {
		return {
			id: contribution.id ?? fallbackId,
			title:
				contribution.title ??
				commands.get(contribution.command)?.title ??
				contribution.command,
			commandId: contribution.command
		};
	}
	if (typeof contribution.title === 'string' && contribution.title.length > 0) {
		return { id: contribution.id ?? fallbackId, title: contribution.title };
	}
	return null;
}

function rebuild(host: PluginHost): void {
	entries.clear();
	const commands = new Map(
		host.registry.list('commands').map((record) => [record.id, record.contribution])
	);
	for (const record of host.registry.list('menus')) {
		const menu: MenuContribution = record.contribution;
		if (typeof menu.slot !== 'string' || menu.slot.length === 0) continue;
		const entry = toEntry(menu, commands, record.id);
		if (!entry) continue;
		const list = entries.get(menu.slot) ?? [];
		list.push(entry);
		entries.set(menu.slot, list);
	}
	for (const listener of Array.from(listeners)) {
		try {
			listener();
		} catch (error) {
			console.error('[yami] plugin menu listener failed:', error);
		}
	}
}

export function startPluginMenuBridge(): void {
	if (started) return;
	started = true;
	void loadHost()
		.then((host) => {
			rebuild(host);
			registrySubscription?.dispose();
			registrySubscription = host.registry.subscribe(() => rebuild(host));
		})
		.catch((error: unknown) => {
			started = false;
			console.warn('[yami] plugin menu bridge failed to start:', error);
		});
}

export function getPluginMenuEntries(slot: string): readonly PluginMenuEntry[] {
	return entries.get(slot) ?? [];
}

export async function runPluginCommand(commandId: string): Promise<unknown> {
	try {
		const host = await loadHost();
		return await host.executeCommand(commandId);
	} catch (error) {
		const { Toast } = await import('@app/components/toast');
		Toast.error(errorMessage(error));
		throw error;
	}
}

export function pluginMenuEntryToMenuItem(entry: PluginMenuEntry): MenuItem {
	if (entry.separator) return { type: 'separator' };
	if (entry.children && entry.children.length > 0) {
		return {
			label: entry.title,
			submenu: entry.children.map((child) => pluginMenuEntryToMenuItem(child))
		};
	}
	if (entry.commandId) {
		const commandId = entry.commandId;
		return {
			label: entry.title,
			click: () => {
				void runPluginCommand(commandId).catch(() => undefined);
			}
		};
	}
	return { label: entry.title, enabled: false };
}

export function appendPluginMenuItems(items: MenuItem[], slot: string): MenuItem[] {
	const pluginEntries = getPluginMenuEntries(slot);
	if (pluginEntries.length === 0) return items;
	return [...items, ...pluginEntries.map((entry) => pluginMenuEntryToMenuItem(entry))];
}
