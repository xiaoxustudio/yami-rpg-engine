import { reactive } from 'vue';
import type { Disposable, IconContribution } from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';

export const iconState = reactive<{ icons: Record<string, IconContribution> }>({
	icons: {}
});

let subscription: Disposable | null = null;

export function attachIconBridge(host: PluginHost): void {
	const rebuild = (): void => {
		const next: Record<string, IconContribution> = {};
		for (const record of host.registry.list('icons')) {
			next[record.id] = record.contribution;
		}
		iconState.icons = next;
	};
	rebuild();
	subscription?.dispose();
	subscription = host.registry.subscribe(rebuild);
}

export function resolvePluginIcon(iconId: string | undefined): IconContribution | null {
	if (!iconId) return null;
	return iconState.icons[iconId] ?? null;
}
