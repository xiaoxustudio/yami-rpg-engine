import type {
	CommandContribution,
	IdentifiedContribution,
	IconContribution,
	InspectorField,
	InspectorSectionContribution,
	MenuContribution,
	SettingsContribution,
	StatusBarContribution,
	ThemeContribution,
	ViewContribution
} from './contributions.js';
import type {
	RuntimeCommandGroupSchema,
	RuntimeCommandSchema,
	RuntimePluginSchema,
	RuntimeScriptSchema,
	RuntimeSystemSchema
} from './runtime.js';

export interface ExtensionPointMap {
	commands: CommandContribution;
	views: ViewContribution;
	menus: MenuContribution;
	statusBar: StatusBarContribution;
	icons: IconContribution;
	'inspector.fields': InspectorField;
	'inspector.sections': InspectorSectionContribution;
	settings: SettingsContribution;
	themes: ThemeContribution;
	'data.types': IdentifiedContribution;
	'file.editors': IdentifiedContribution;
	'canvas.tools': IdentifiedContribution;
	'canvas.overlays': IdentifiedContribution;
	importers: IdentifiedContribution;
	exporters: IdentifiedContribution;
	validators: IdentifiedContribution;
	'project.templates': IdentifiedContribution;
	'runtime.commands': RuntimeCommandSchema;
	'runtime.commandGroups': RuntimeCommandGroupSchema;
	'runtime.plugins': RuntimePluginSchema;
	'runtime.scripts': RuntimeScriptSchema;
	'runtime.systems': RuntimeSystemSchema;
}

export type ExtensionPointId = keyof ExtensionPointMap;
export type ContributionOf<K extends ExtensionPointId> = ExtensionPointMap[K];

export const EXTENSION_POINTS: readonly ExtensionPointId[] = [
	'commands',
	'views',
	'menus',
	'statusBar',
	'icons',
	'inspector.fields',
	'inspector.sections',
	'settings',
	'themes',
	'data.types',
	'file.editors',
	'canvas.tools',
	'canvas.overlays',
	'importers',
	'exporters',
	'validators',
	'project.templates',
	'runtime.commands',
	'runtime.commandGroups',
	'runtime.plugins',
	'runtime.scripts',
	'runtime.systems'
];

export const OPTIONAL_ID_POINTS: readonly ExtensionPointId[] = ['menus', 'statusBar'];

export type PluginContributions = {
	[K in ExtensionPointId]?: ContributionOf<K>[];
};
