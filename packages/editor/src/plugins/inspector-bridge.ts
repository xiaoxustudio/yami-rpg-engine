import { shallowRef } from 'vue';
import type { Disposable, InspectorSectionContribution } from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';

export interface InspectorSectionEntry {
	readonly id: string;
	readonly pluginId: string;
	readonly title: string;
	readonly target: string | undefined;
	readonly component: unknown;
	readonly order: number;
}

export const activeInspectorType = shallowRef<string | null>(null);
export const inspectorSections = shallowRef<InspectorSectionEntry[]>([]);

let host: PluginHost | null = null;
let subscription: Disposable | null = null;

function rebuild(): void {
	if (!host) {
		inspectorSections.value = [];
		return;
	}
	const next: InspectorSectionEntry[] = [];
	for (const record of host.registry.list('inspector.sections')) {
		const section: InspectorSectionContribution = record.contribution;
		next.push({
			id: record.id,
			pluginId: record.pluginId,
			title: section.title ?? record.id,
			target: section.target,
			component: section.component,
			order: record.order
		});
	}
	inspectorSections.value = next;
}

function fireForActiveType(): void {
	if (!host || !activeInspectorType.value) return;
	void host.fireActivationEvent(`onInspector:${activeInspectorType.value}`);
}

export function setActiveInspectorType(type: string | null): void {
	activeInspectorType.value = type;
	fireForActiveType();
}

export function attachInspectorBridge(hostValue: PluginHost): void {
	host = hostValue;
	rebuild();
	subscription?.dispose();
	subscription = host.registry.subscribe(rebuild);
	fireForActiveType();
}

export function visibleInspectorSections(
	type: string | null = activeInspectorType.value
): InspectorSectionEntry[] {
	if (!type) return [];
	return inspectorSections.value.filter(
		(section) =>
			section.component !== undefined &&
			(section.target === undefined || section.target === type)
	);
}
