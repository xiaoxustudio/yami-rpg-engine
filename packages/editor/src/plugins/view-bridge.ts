import { shallowRef } from 'vue';
import type { Disposable, ViewContribution } from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';

export interface PluginViewEntry {
	readonly id: string;
	readonly pluginId: string;
	readonly title: string;
	readonly location: string | undefined;
	readonly order: number;
}

export const pluginViews = shallowRef<PluginViewEntry[]>([]);

const known = new Map<string, PluginViewEntry>();
let subscription: Disposable | null = null;

export function pluginViewTabValue(viewId: string): string {
	return `pluginView:${viewId}`;
}

export function parsePluginViewTabValue(tab: string): string | null {
	return tab.startsWith('pluginView:') ? tab.slice('pluginView:'.length) : null;
}

function rebuild(host: PluginHost): void {
	const current = new Map<string, PluginViewEntry>();
	for (const record of host.registry.list('views')) {
		const view: ViewContribution = record.contribution;
		current.set(record.id, {
			id: record.id,
			pluginId: record.pluginId,
			title: view.title ?? record.id,
			location: typeof view.location === 'string' ? view.location : undefined,
			order: record.order
		});
	}
	for (const [id, entry] of known) {
		if (!current.has(id)) current.set(id, entry);
	}
	known.clear();
	for (const [id, entry] of current) known.set(id, entry);
	pluginViews.value = Array.from(current.values());
}

export function attachViewBridge(host: PluginHost): void {
	rebuild(host);
	subscription?.dispose();
	subscription = host.registry.subscribe(() => rebuild(host));
}
