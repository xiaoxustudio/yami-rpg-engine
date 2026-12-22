import { describe, expect, it } from 'vitest';
import {
	metaToRuntimePlugin,
	parameterToFieldDescriptor,
	parameterToRuntimeSchema
} from '@app/plugins/runtime-plugin-adapter';
import { loadProjectRuntimePlugins } from '@app/plugins/runtime-project-sync';
import { projectRuntimePlugins, syncProjectRuntimePlugins } from '@app/plugins/runtime-bridge';
import { buildRuntimePluginPackage } from '@app/plugins/runtime-plugin-package';

describe('runtime plugin adapter', () => {
	it('maps JSDoc parameter shapes into runtime parameter schemas and field descriptors', () => {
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

	it('adapts project plugin items and their meta into RuntimePluginSchema', () => {
		const plugin = metaToRuntimePlugin({
			item: { id: 'p1', enabled: true, parameters: { count: 2 } },
			meta: {
				overview: {
					plugin: 'Inventory+',
					author: 'Yami',
					version: '1.2.0',
					desc: 'Inventory helpers',
					requires: [{ plugin: 'base', version: '>=1.0.0' }],
					code: '/** @plugin */'
				},
				parameters: [{ key: 'count', type: 'number', value: 1 }]
			}
		});
		expect(plugin).toMatchObject({
			id: 'p1',
			title: 'Inventory+',
			author: 'Yami',
			version: '1.2.0',
			enabled: true,
			description: 'Inventory helpers',
			requires: [{ id: 'base', version: '>=1.0.0' }],
			values: { count: 2 }
		});
		expect(plugin.parameters?.[0]).toMatchObject({ key: 'count', type: 'number' });
	});

	it('loads project runtime plugins from a source and exports a package', async () => {
		const plugins = await loadProjectRuntimePlugins({
			items: [{ id: 'p1', enabled: false }, { id: 'p2' }],
			loadMeta: (id) => (id === 'p1' ? { overview: { desc: 'one' } } : null)
		});
		expect(plugins).toHaveLength(2);
		expect(plugins[0]).toMatchObject({ id: 'p1', description: 'one', enabled: false });
		expect(projectRuntimePlugins.value).toHaveLength(2);
		const packaged = buildRuntimePluginPackage(plugins);
		expect(packaged.schemaVersion).toBe(1);
		expect(packaged.plugins.map((entry) => entry.id)).toEqual(['p1', 'p2']);
		syncProjectRuntimePlugins([]);
		expect(projectRuntimePlugins.value).toEqual([]);
	});
});
