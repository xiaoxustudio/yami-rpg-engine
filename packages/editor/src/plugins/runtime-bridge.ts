import { reactive, shallowRef } from 'vue';
import type {
	Disposable,
	RuntimeCommandSchema,
	RuntimePluginSchema,
	RuntimeSystemSchema
} from '@yami/plugin-sdk';
import type { PluginHost } from '@yami/plugin-host';

export const runtimeRegistryState = reactive({
	plugins: [] as RuntimePluginSchema[],
	commands: [] as RuntimeCommandSchema[],
	systems: [] as RuntimeSystemSchema[]
});

export const projectRuntimePlugins = shallowRef<RuntimePluginSchema[]>([]);

let subscription: Disposable | null = null;

export function attachRuntimeBridge(host: PluginHost): void {
	const rebuild = (): void => {
		runtimeRegistryState.plugins = host.registry
			.list('runtime.plugins')
			.map((record) => record.contribution);
		runtimeRegistryState.commands = host.registry.list('runtime.commands').map((record) => {
			const contribution = record.contribution;
			return Object.assign({}, contribution, {
				pluginId: contribution.pluginId ?? record.pluginId
			});
		});
		runtimeRegistryState.systems = host.registry
			.list('runtime.systems')
			.map((record) => record.contribution);
	};
	rebuild();
	subscription?.dispose();
	subscription = host.registry.subscribe(rebuild);
}

export function syncProjectRuntimePlugins(plugins: RuntimePluginSchema[]): void {
	projectRuntimePlugins.value = plugins;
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
