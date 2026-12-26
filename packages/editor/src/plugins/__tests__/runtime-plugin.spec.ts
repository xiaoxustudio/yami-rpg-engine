import { describe, expect, it } from 'vitest';
import {
	parameterToFieldDescriptor,
	parameterToRuntimeSchema
} from '@app/plugins/runtime-plugin-adapter';
import { definePlugin, type PluginManifest } from '@open-yami/plugin-sdk';
import { PluginHost } from '@open-yami/plugin-host';
import {
	activeRuntimeCommandGroups,
	activeRuntimeCommands,
	activeRuntimePlugins,
	activeRuntimeScripts,
	attachRuntimeBridge,
	executeRuntimeCommand,
	runtimeRegistryState,
	runtimeTemplate,
	setRuntimeTemplate
} from '@app/plugins/runtime-bridge';
import { buildRuntimeMetaMap, lookupRuntimeMeta } from '@app/plugins/runtime-meta';
import { buildRuntimePluginPackage } from '@app/plugins/runtime-plugin-package';

const templateManifest: PluginManifest = {
	manifestVersion: 2,
	id: 'template-arpg.demo',
	kind: 'command',
	template: 'template-arpg',
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	contributes: {
		'runtime.plugins': [
			{
				id: 'plugin-runtime',
				title: 'Runtime Plugin',
				parameters: [{ key: 'count', type: 'number', title: 'Count', default: 1 }]
			}
		],
		'runtime.commands': [
			{
				id: 'command-runtime',
				title: 'Runtime Command',
				keywords: 'runtimeCommand',
				parameters: [{ key: 'target', type: 'actor-getter', title: 'Target' }]
			}
		],
		'runtime.commandGroups': [
			{
				id: 'group-runtime',
				title: 'Runtime Command Group',
				description: 'Grouped runtime commands',
				commands: [
					{
						id: 'nested-command',
						title: 'Nested Command',
						parameters: [{ key: 'enabled', type: 'boolean', title: 'Enabled' }]
					}
				]
			}
		],
		'runtime.scripts': [
			{
				id: 'script-runtime',
				title: 'Runtime Script',
				role: 'scene',
				parameters: [{ key: 'speed', type: 'number', title: 'Speed' }]
			}
		]
	}
};

describe('runtime plugin adapter', () => {
	it('maps parameter shapes into runtime parameter schemas and field descriptors', () => {
		const schema = parameterToRuntimeSchema({
			key: 'count',
			type: 'number',
			value: 3,
			alias: 'Count',
			desc: 'How many',
			min: 1,
			max: 9,
			decimals: 0,
			validate: { notEmpty: true, pattern: /^\d+$/ }
		});
		expect(schema).toMatchObject({
			key: 'count',
			type: 'number',
			title: 'Count',
			description: 'How many',
			default: 3,
			minimum: 1,
			maximum: 9,
			decimals: 0,
			required: true,
			pattern: '^\\d+$'
		});
		expect(parameterToFieldDescriptor(schema)).toMatchObject({
			key: 'count',
			kind: 'number',
			title: 'Count',
			minimum: 1,
			maximum: 9
		});
		const select = parameterToFieldDescriptor(
			parameterToRuntimeSchema({
				key: 'mode',
				type: 'option',
				value: 'a',
				options: ['a', 'b']
			})
		);
		expect(select).toMatchObject({
			kind: 'select',
			options: [
				{ label: 'a', value: 'a' },
				{ label: 'b', value: 'b' }
			]
		});
		const custom = parameterToFieldDescriptor(
			parameterToRuntimeSchema({ key: 'target', type: 'variable-getter' })
		);
		expect(custom.kind).toBe('custom');
		expect(custom.fieldType).toBe('variable-getter');
	});
});

describe('template-linked runtime extensions', () => {
	it('registers runtime plugins, commands and scripts by template and filters them reactively', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest: templateManifest,
			load: () => ({ default: definePlugin({}) })
		});
		await host.addSource({
			manifest: {
				manifestVersion: 2,
				id: 'editor.only',
				kind: 'editor',
				version: '1.0.0',
				contributes: {
					'runtime.commands': [{ id: 'editor-command', title: 'Editor Command' }]
				}
			},
			load: () => ({ default: definePlugin({}) })
		});
		attachRuntimeBridge(host);
		expect(runtimeRegistryState.commands.map((command) => command.id)).toEqual([
			'command-runtime',
			'editor-command',
			'nested-command'
		]);
		expect(runtimeRegistryState.commandGroups.map((group) => group.id)).toEqual([
			'group-runtime'
		]);
		setRuntimeTemplate('');
		expect(activeRuntimeCommands().map((command) => command.id)).toEqual(['editor-command']);
		setRuntimeTemplate('template-arpg');
		expect(activeRuntimeCommandGroups().map((group) => group.id)).toEqual(['group-runtime']);
		expect(
			activeRuntimeCommands().find((command) => command.id === 'nested-command')?.groupId
		).toBe('group-runtime');
		expect(activeRuntimePlugins().map((plugin) => plugin.id)).toEqual(['plugin-runtime']);
		expect(activeRuntimeCommands().map((command) => command.id)).toEqual([
			'command-runtime',
			'editor-command',
			'nested-command'
		]);
		expect(activeRuntimeScripts().map((script) => script.id)).toEqual(['script-runtime']);
		const meta = buildRuntimeMetaMap();
		expect(meta['command-runtime']?.parameters[0]).toMatchObject({
			key: 'target',
			type: 'actor-getter',
			alias: 'Target'
		});
		expect(lookupRuntimeMeta('plugin-runtime')?.overview.plugin).toBe('Runtime Plugin');
		expect(lookupRuntimeMeta('nested-command')?.parameters[0]).toMatchObject({
			key: 'enabled',
			type: 'boolean'
		});
		expect(runtimeTemplate.value).toBe('template-arpg');
	});

	it('exports a versioned runtime extension package', () => {
		const packaged = buildRuntimePluginPackage({
			plugins: [
				{
					id: 'p1',
					title: 'P1',
					template: 'template-arpg',
					parameters: [],
					values: {}
				}
			],
			commands: [{ id: 'c1', title: 'C1', template: 'template-arpg', parameters: [] }],
			commandGroups: [
				{ id: 'g1', title: 'G1', description: 'Group', template: 'template-arpg' }
			],
			scripts: [{ id: 's1', title: 'S1', template: 'template-arpg', role: 'scene' }]
		});
		expect(packaged.schemaVersion).toBe(2);
		expect(packaged.template).toBe('template-arpg');
		expect(packaged.plugins.map((entry) => entry.id)).toEqual(['p1']);
		expect(packaged.commands.map((entry) => entry.id)).toEqual(['c1']);
		expect(packaged.commandGroups).toMatchObject([
			{ id: 'g1', title: 'G1', description: 'Group', template: 'template-arpg' }
		]);
		expect(packaged.scripts.map((entry) => entry.id)).toEqual(['s1']);
	});
	it('executes commands declared inside runtime command groups', async () => {
		const host = new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0' });
		await host.addSource({
			manifest: {
				manifestVersion: 2,
				id: 'group.test',
				kind: 'runtime',
				template: 'template-arpg',
				version: '1.0.0'
			},
			load: () => ({
				default: definePlugin({
					activate(ctx) {
						ctx.register('runtime.commandGroups', {
							id: 'group-live',
							title: 'Live Group',
							commands: [
								{
									id: 'grouped-command',
									title: 'Grouped Command',
									run: () => 'grouped'
								}
							]
						});
					}
				})
			})
		});
		attachRuntimeBridge(host);
		setRuntimeTemplate('template-arpg');
		await host.activate('group.test');
		expect(activeRuntimeCommands().map((command) => command.id)).toContain('grouped-command');
		await expect(
			executeRuntimeCommand(host, { id: 'grouped-command', pluginId: 'group.test' })
		).resolves.toBe('grouped');
	});
});
