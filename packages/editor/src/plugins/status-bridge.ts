import { reactive } from 'vue';
import type { Disposable, StatusBarContribution } from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';

export interface StatusBarEntry extends StatusBarContribution {
	readonly id: string;
	readonly pluginId: string;
	readonly order: number;
}

export const statusBarState = reactive<{
	entries: StatusBarEntry[];
	attached: boolean;
}>({
	entries: [],
	attached: false
});

let subscription: Disposable | null = null;

export function attachStatusBarBridge(host: PluginHost): void {
	const rebuild = (): void => {
		const next: StatusBarEntry[] = [];
		for (const record of host.registry.list('statusBar')) {
			next.push({
				...record.contribution,
				id: record.id,
				pluginId: record.pluginId,
				order: record.order
			});
		}
		statusBarState.entries = next;
	};
	rebuild();
	subscription?.dispose();
	subscription = host.registry.subscribe(rebuild);
	statusBarState.attached = true;
}
