/* oxlint-disable eslint/no-await-in-loop -- 按插件顺序加载 JSDoc 元数据 */
import type { RuntimePluginSchema } from '@yami/plugin-sdk';
import { Data } from '@app/data/data-object.ts';
import {
	metaToRuntimePlugin,
	type RuntimePluginItemSource,
	type RuntimePluginMetaSource
} from './runtime-plugin-adapter';
import { syncProjectRuntimePlugins } from './runtime-bridge';

export interface RuntimePluginLoadSource {
	items?: RuntimePluginItemSource[];
	loadMeta?: (
		id: string
	) =>
		| Promise<RuntimePluginMetaSource | null | undefined>
		| RuntimePluginMetaSource
		| null
		| undefined;
}

function projectItems(): RuntimePluginItemSource[] {
	const plugins = Data.plugins as unknown;
	return Array.isArray(plugins) ? (plugins as RuntimePluginItemSource[]) : [];
}

async function loadProjectMeta(id: string): Promise<RuntimePluginMetaSource | null> {
	const scripts = Data.scripts as Record<string, unknown> | null;
	if (!scripts) return null;
	try {
		const value = await Promise.resolve(scripts[id]);
		return value && typeof value === 'object' ? (value as RuntimePluginMetaSource) : null;
	} catch {
		return null;
	}
}

export async function loadProjectRuntimePlugins(
	source: RuntimePluginLoadSource = {}
): Promise<RuntimePluginSchema[]> {
	const items = source.items ?? projectItems();
	const loadMeta = source.loadMeta ?? loadProjectMeta;
	const schemas: RuntimePluginSchema[] = [];
	for (const item of items) {
		let meta: RuntimePluginMetaSource | null = null;
		try {
			meta = (await loadMeta(item.id)) ?? null;
		} catch {
			meta = null;
		}
		schemas.push(metaToRuntimePlugin({ item, meta }));
	}
	syncProjectRuntimePlugins(schemas);
	return schemas;
}
