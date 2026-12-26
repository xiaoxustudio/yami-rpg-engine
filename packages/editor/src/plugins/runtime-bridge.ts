import { reactive, ref } from 'vue';
import type {
	Disposable,
	RuntimeCommandGroupSchema,
	RuntimeCommandSchema,
	RuntimePluginSchema,
	RuntimeScriptSchema,
	RuntimeSystemSchema
} from '@open-yami/plugin-sdk';
import type { PluginHost } from '@open-yami/plugin-host';

export type RuntimeContribution<T> = T & {
	template?: string;
	pluginKind?: string;
	pluginId?: string;
};

export const runtimeTemplate = ref('');

export const runtimeRegistryState = reactive({
	plugins: [] as RuntimeContribution<RuntimePluginSchema>[],
	commands: [] as RuntimeContribution<RuntimeCommandSchema>[],
	commandGroups: [] as RuntimeContribution<RuntimeCommandGroupSchema>[],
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
		const commandGroups = host.registry.list('runtime.commandGroups').map((record) => {
			const contribution = record.contribution;
			return Object.assign(annotate(contribution, record.pluginId, host), {
				pluginId: contribution.pluginId ?? record.pluginId
			});
		}) as RuntimeContribution<RuntimeCommandGroupSchema>[];
		runtimeRegistryState.commandGroups = commandGroups;
		const commands = host.registry.list('runtime.commands').map((record) => {
			const contribution = record.contribution;
			return Object.assign(annotate(contribution, record.pluginId, host), {
				pluginId: contribution.pluginId ?? record.pluginId
			});
		}) as RuntimeContribution<RuntimeCommandSchema>[];
		const known = new Set(commands.map((command) => command.id));
		for (const group of commandGroups) {
			if (!Array.isArray(group.commands)) continue;
			for (const command of group.commands) {
				if (!command || typeof command.id !== 'string' || known.has(command.id)) continue;
				known.add(command.id);
				commands.push(
					Object.assign(annotate(command, group.pluginId ?? '', host), {
						pluginId: command.pluginId ?? group.pluginId,
						groupId: command.groupId ?? group.id
					})
				);
			}
		}
		runtimeRegistryState.commands = commands;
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

export function activeRuntimeCommandGroups(): RuntimeContribution<RuntimeCommandGroupSchema>[] {
	return runtimeRegistryState.commandGroups.filter(matchesRuntimeTemplate);
}

export function activeRuntimeScripts(): RuntimeContribution<RuntimeScriptSchema>[] {
	return runtimeRegistryState.scripts.filter(matchesRuntimeTemplate);
}

export function isEditorRuntimeCommand(command: { pluginKind?: string }): boolean {
	return !command.pluginKind || command.pluginKind === 'editor';
}

function findLiveRuntimeCommand(
	host: PluginHost,
	commandId: string
): RuntimeCommandSchema | undefined {
	const direct = host.registry.get('runtime.commands', commandId)?.contribution;
	if (direct) return direct;
	for (const record of host.registry.list('runtime.commandGroups')) {
		const commands = record.contribution.commands;
		if (!Array.isArray(commands)) continue;
		const nested = commands.find((command) => command && command.id === commandId);
		if (nested) return nested;
	}
	return undefined;
}

export async function executeRuntimeCommand(
	host: PluginHost,
	command: RuntimeCommandSchema
): Promise<unknown> {
	let live = findLiveRuntimeCommand(host, command.id);
	if (command.pluginId) {
		await host.activate(command.pluginId);
		live = findLiveRuntimeCommand(host, command.id);
	}
	if (!live?.run) {
		throw new Error(`Runtime command "${command.id}" has no runner`);
	}
	return await live.run({});
}
