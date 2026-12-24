import { reactive, ref } from 'vue';
import type {
	Disposable,
	RuntimeCommandSchema,
	RuntimePluginSchema,
	RuntimeScriptSchema,
	RuntimeSystemSchema
} from '@yami/plugin-sdk';
import type { PluginHost } from '@yami/plugin-host';

export type RuntimeContribution<T> = T & {
	template?: string;
	pluginKind?: string;
	pluginId?: string;
};

export const runtimeTemplate = ref('');

export const runtimeRegistryState = reactive({
	plugins: [] as RuntimeContribution<RuntimePluginSchema>[],
	commands: [] as RuntimeContribution<RuntimeCommandSchema>[],
	scripts: [] as RuntimeContribution<RuntimeScriptSchema>[],
	systems: [] as RuntimeContribution<RuntimeSystemSchema>[]
});

let subscription: Disposable | null = null;

function annotate<T extends object>(
	contribution: T,
	pluginId: string,
	host: PluginHost
): T & { template?: string; pluginKind?: string; pluginId: string } {
	const snapshot = host.get(pluginId);
	const own = (contribution as { template?: unknown }).template;
	const template =
		typeof own === 'string' && own.length > 0 ? own : snapshot?.template || undefined;
	return {
		...contribution,
		template,
		pluginKind: snapshot?.kind,
		pluginId
	};
}

export function attachRuntimeBridge(host: PluginHost): void {
	const rebuild = (): void => {
		runtimeRegistryState.plugins = host.registry
			.list('runtime.plugins')
			.map((record) =>
				annotate(record.contribution, record.pluginId, host)
			) as RuntimeContribution<RuntimePluginSchema>[];
		runtimeRegistryState.commands = host.registry.list('runtime.commands').map((record) => {
			const contribution = record.contribution;
			return Object.assign(annotate(contribution, record.pluginId, host), {
				pluginId: contribution.pluginId ?? record.pluginId
			});
		}) as RuntimeContribution<RuntimeCommandSchema>[];
		runtimeRegistryState.scripts = host.registry
			.list('runtime.scripts')
			.map((record) =>
				annotate(record.contribution, record.pluginId, host)
			) as RuntimeContribution<RuntimeScriptSchema>[];
		runtimeRegistryState.systems = host.registry
			.list('runtime.systems')
			.map((record) =>
				annotate(record.contribution, record.pluginId, host)
			) as RuntimeContribution<RuntimeSystemSchema>[];
	};
	rebuild();
	subscription?.dispose();
	subscription = host.registry.subscribe(rebuild);
}

export function setRuntimeTemplate(template: string | undefined): void {
	runtimeTemplate.value = typeof template === 'string' ? template : '';
}

export function matchesRuntimeTemplate(entry: { template?: string }): boolean {
	if (!entry.template) return true;
	return entry.template === runtimeTemplate.value;
}

export function activeRuntimePlugins(): RuntimeContribution<RuntimePluginSchema>[] {
	return runtimeRegistryState.plugins.filter(matchesRuntimeTemplate);
}

export function activeRuntimeCommands(): RuntimeContribution<RuntimeCommandSchema>[] {
	return runtimeRegistryState.commands.filter(matchesRuntimeTemplate);
}

export function activeRuntimeScripts(): RuntimeContribution<RuntimeScriptSchema>[] {
	return runtimeRegistryState.scripts.filter(matchesRuntimeTemplate);
}

export function isEditorRuntimeCommand(command: { pluginKind?: string }): boolean {
	return !command.pluginKind || command.pluginKind === 'editor';
}

export async function executeRuntimeCommand(
	host: PluginHost,
	command: RuntimeCommandSchema
): Promise<unknown> {
	let live = host.registry.get('runtime.commands', command.id)?.contribution;
	if (command.pluginId) {
		await host.activate(command.pluginId);
		live = host.registry.get('runtime.commands', command.id)?.contribution;
	}
	if (!live?.run) {
		throw new Error(`Runtime command "${command.id}" has no runner`);
	}
	return await live.run({});
}
