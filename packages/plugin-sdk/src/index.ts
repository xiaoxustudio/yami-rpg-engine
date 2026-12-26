export const PLUGIN_API_VERSION = '2.0.0';
export const PLUGIN_MANIFEST_VERSION = 2;

export type PluginKind = 'editor' | 'runtime' | 'command' | 'script';

export const PLUGIN_KINDS: readonly PluginKind[] = ['editor', 'runtime', 'command', 'script'];

export const TEMPLATE_IDS = /^[a-z0-9][a-z0-9._-]*$/;

export function isPluginKind(value: unknown): value is PluginKind {
	return typeof value === 'string' && PLUGIN_KINDS.includes(value as PluginKind);
}

export function isTemplateId(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= 100 &&
		TEMPLATE_IDS.test(value)
	);
}

export function isTemplateLinkedKind(kind: PluginKind): boolean {
	return kind === 'runtime' || kind === 'command' || kind === 'script';
}

export interface Disposable {
	dispose(): void;
}

export type DisposeFn = () => void;

export function toDisposable(fn: DisposeFn): Disposable {
	let disposed = false;
	return {
		dispose() {
			if (disposed) return;
			disposed = true;
			fn();
		}
	};
}

export function disposeSafely(disposable: Disposable | DisposeFn): void {
	try {
		if (typeof disposable === 'function') disposable();
		else disposable.dispose();
	} catch (error) {
		console.error('[yami] disposable failed:', error);
	}
}

export class Scope {
	private _disposed = false;
	private readonly disposables: Disposable[] = [];

	get disposed(): boolean {
		return this._disposed;
	}

	add<T extends Disposable | DisposeFn>(value: T): Disposable {
		const disposable: Disposable =
			typeof value === 'function' ? toDisposable(value as DisposeFn) : (value as Disposable);
		if (this._disposed) {
			disposeSafely(disposable);
			return disposable;
		}
		this.disposables.push(disposable);
		return disposable;
	}

	dispose(): void {
		if (this._disposed) return;
		this._disposed = true;
		for (let index = this.disposables.length - 1; index >= 0; index--) {
			disposeSafely(this.disposables[index]);
		}
		this.disposables.length = 0;
	}
}

export type PluginPermission =
	| 'project:read'
	| 'project:write'
	| 'project:files'
	| 'user:files'
	| 'clipboard'
	| 'network'
	| 'shell'
	| 'preview:run';

export const KNOWN_PERMISSIONS: readonly PluginPermission[] = [
	'project:read',
	'project:write',
	'project:files',
	'user:files',
	'clipboard',
	'network',
	'shell',
	'preview:run'
];

export class CapabilityError extends Error {
	readonly permission: string;
	readonly pluginId: string | undefined;

	constructor(permission: string, pluginId?: string, detail?: string) {
		super(
			`[yami] plugin${pluginId ? ` "${pluginId}"` : ''} lacks permission "${permission}"${detail ? ` (${detail})` : ''}`
		);
		this.name = 'CapabilityError';
		this.permission = permission;
		this.pluginId = pluginId;
	}
}

export interface CapabilityGuard {
	has(permission: string): boolean;
	require(permission: string, detail?: string): void;
}

export interface ProjectSummary {
	open: boolean;
	name: string;
	path: string;
	template?: string;
}

export interface CoreInfo {
	editor: string;
	core: string;
	pluginApi: string;
}

export interface CoreFacade {
	readonly info: CoreInfo;
	readonly project: {
		summary(): ProjectSummary | null;
	};
	readonly [key: string]: unknown;
}

export type ActivationEvent =
	| 'onStartup'
	| 'onProjectOpen'
	| `onTemplate:${string}`
	| `onView:${string}`
	| `onCommand:${string}`
	| (string & {});

export interface LocalizableContribution {
	i18nKey?: string;
	titleKey?: string;
	descriptionKey?: string;
	labelKey?: string;
}

export interface CommandContribution extends LocalizableContribution {
	id: string;
	title?: string;
	category?: string;
	description?: string;
	keywords?: string[];
	icon?: string;
	keybindings?: string[];
	run?: (args?: unknown) => unknown;
	[key: string]: unknown;
}

export type ViewLocation =
	| 'panel'
	| 'leftSidebar'
	| 'rightSidebar'
	| 'bottomPanel'
	| 'toolWindow'
	| 'mainArea'
	| (string & {});

export interface ViewContribution extends LocalizableContribution {
	id: string;
	title?: string;
	description?: string;
	location?: ViewLocation;
	icon?: string;
	order?: number;
	when?: string;
	component?: unknown;
	[key: string]: unknown;
}

export interface MenuContribution extends LocalizableContribution {
	id?: string;
	slot?: string;
	command?: string;
	title?: string;
	icon?: string;
	order?: number;
	when?: string;
	separator?: boolean;
	submenu?: MenuContribution[];
	[key: string]: unknown;
}

export interface StatusBarContribution extends LocalizableContribution {
	id?: string;
	position?: 'left' | 'right';
	text?: string;
	icon?: string;
	tooltip?: string;
	textKey?: string;
	tooltipKey?: string;
	command?: string;
	order?: number;
	component?: unknown;
	[key: string]: unknown;
}

export interface IconContribution extends LocalizableContribution {
	id: string;
	title?: string;
	glyph?: string;
	svg?: string;
	[key: string]: unknown;
}

export interface InspectorField extends LocalizableContribution {
	type: string;
	id?: string;
	title?: string;
	description?: string;
	component?: unknown;
	priority?: number;
	[key: string]: unknown;
}

export interface InspectorSectionContribution extends LocalizableContribution {
	id: string;
	title?: string;
	target?: string;
	component?: unknown;
	order?: number;
	[key: string]: unknown;
}

export type SettingsValueType = 'string' | 'number' | 'boolean' | 'select' | 'custom';

export interface SettingsOption {
	label: string;
	value: string | number | boolean;
}

export interface SettingsPropertySchema {
	type: SettingsValueType;
	fieldType?: string;
	title?: string;
	description?: string;
	default?: unknown;
	options?: SettingsOption[];
	minimum?: number;
	maximum?: number;
	step?: number;
	placeholder?: string;
}

export interface SettingsSchema {
	type?: 'object';
	properties: Record<string, SettingsPropertySchema>;
	required?: string[];
}

export interface SettingsContribution extends LocalizableContribution {
	id: string;
	title?: string;
	description?: string;
	scope?: 'application' | 'profile' | 'project';
	schema: SettingsSchema;
	[key: string]: unknown;
}

export interface ThemeContribution extends LocalizableContribution {
	id: string;
	title?: string;
	kind?: 'dark' | 'light';
	tokens: Record<string, string>;
	[key: string]: unknown;
}

export interface IdentifiedContribution extends LocalizableContribution {
	id: string;
	title?: string;
	description?: string;
	[key: string]: unknown;
}

export interface RuntimeParameterOption {
	label?: string;
	labelKey?: string;
	value: string | number | boolean;
}

export type RuntimeParameterType =
	| 'string'
	| 'number'
	| 'boolean'
	| 'option'
	| 'file'
	| 'color'
	| 'variable'
	| 'variable-getter'
	| 'keycode'
	| 'number[]'
	| 'string[]'
	| 'option[]'
	| 'repeatable-group'
	| 'param-list'
	| (string & {});

export interface RuntimeParameterSchema {
	key: string;
	type: RuntimeParameterType;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	group?: string | null;
	alias?: string;
	default?: unknown;
	value?: unknown;
	options?: RuntimeParameterOption[];
	minimum?: number;
	maximum?: number;
	step?: number;
	decimals?: number;
	pattern?: string;
	required?: boolean;
	minLength?: number;
	maxLength?: number;
	itemType?: string;
	repeatableGroup?: { parameters: RuntimeParameterSchema[] };
	readonly?: boolean;
	hidden?: boolean;
	placeholder?: string;
	label?: string;
	filter?: string;
	prefix?: string;
	suffix?: string;
	wrap?: boolean;
	[k: string]: unknown;
}

export interface RuntimePluginDependency {
	id: string;
	version?: string;
}

export interface RuntimePluginSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	author?: string;
	version?: string;
	link?: string;
	deprecated?: string | boolean;
	enabled?: boolean;
	requires?: RuntimePluginDependency[];
	parameters?: RuntimeParameterSchema[];
	values?: Record<string, unknown>;
	code?: string;
	order?: number;
	template?: string;
	script?: string;
	files?: string[];
	[k: string]: unknown;
}

export interface RuntimeCommandSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	pluginId?: string;
	groupId?: string;
	parameters?: RuntimeParameterSchema[];
	order?: number;
	run?: (args?: Record<string, unknown>) => unknown;
	template?: string;
	alias?: string;
	keywords?: string;
	code?: string;
	script?: string;
	enabled?: boolean;
	[k: string]: unknown;
}

export interface RuntimeCommandGroupSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	order?: number;
	template?: string;
	commands?: RuntimeCommandSchema[];
	[k: string]: unknown;
}

export interface RuntimeScriptSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	role?: string;
	script?: string;
	code?: string;
	template?: string;
	order?: number;
	parameters?: RuntimeParameterSchema[];
	[k: string]: unknown;
}

export interface RuntimeSystemSchema {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	order?: number;
	template?: string;
	[k: string]: unknown;
}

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

export interface PluginEngines {
	editor?: string;
	core?: string;
	pluginApi?: string;
}

export interface PluginManifest {
	manifestVersion: number;
	id: string;
	kind: PluginKind;
	template?: string;
	version: string;
	displayName?: string;
	description?: string;
	author?: string;
	homepage?: string;
	engines?: PluginEngines;
	permissions?: PluginPermission[];
	activationEvents?: ActivationEvent[];
	devEntry?: string;
	displayNameKey?: string;
	descriptionKey?: string;
	dependencies?: Record<string, string>;
	optionalDependencies?: Record<string, string>;
	entries?: Record<string, string | undefined>;
	contributes?: PluginContributions;
	[key: string]: unknown;
}

export interface ManifestIssue {
	path: string;
	message: string;
	severity: 'error' | 'warning';
}

export interface ManifestValidationResult {
	ok: boolean;
	issues: ManifestIssue[];
}

export function readManifestFromPackage(pkg: unknown): unknown {
	if (!pkg || typeof pkg !== 'object') return undefined;
	const yami = (pkg as { yami?: unknown }).yami;
	if (!yami || typeof yami !== 'object') return undefined;
	const holder = yami as { plugin?: unknown };
	if (!holder.plugin || typeof holder.plugin !== 'object') return undefined;
	return holder.plugin;
}

export function pluginManifestVersion(manifest: unknown): number | undefined {
	if (!manifest || typeof manifest !== 'object') return undefined;
	const value = (manifest as { manifestVersion?: unknown }).manifestVersion;
	return typeof value === 'number' ? value : undefined;
}

export const PLUGIN_IDS = /^[a-z0-9][a-z0-9._-]*$/;
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

export function isPluginId(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= 100 &&
		PLUGIN_IDS.test(value)
	);
}

function issue(
	issues: ManifestIssue[],
	path: string,
	message: string,
	severity: ManifestIssue['severity'] = 'error'
): void {
	issues.push({ path, message, severity });
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateStringRecord(value: unknown, path: string, issues: ManifestIssue[]): void {
	if (value === undefined) return;
	if (!isRecord(value)) {
		issue(issues, path, '必须是 { 名称: 字符串 } 对象');
		return;
	}
	for (const [key, entry] of Object.entries(value)) {
		if (typeof entry !== 'string') issue(issues, `${path}.${key}`, '必须是非空字符串');
	}
}

export function validateManifest(raw: unknown): ManifestValidationResult {
	const issues: ManifestIssue[] = [];
	if (!isRecord(raw)) {
		issue(issues, '', 'manifest 必须是对象');
		return { ok: false, issues };
	}
	const manifest = raw;

	if (manifest.manifestVersion !== PLUGIN_MANIFEST_VERSION) {
		issue(issues, 'manifestVersion', `仅支持 manifestVersion ${PLUGIN_MANIFEST_VERSION}`);
	}
	if (!isPluginId(manifest.id)) {
		issue(issues, 'id', '插件 id 必须是小写字母/数字/点/下划线/短横线组成的非空字符串');
	}
	if (!isPluginKind(manifest.kind)) {
		issue(issues, 'kind', `kind 必须是 ${PLUGIN_KINDS.join(' / ')} 之一`);
	} else if (isTemplateLinkedKind(manifest.kind)) {
		if (!isTemplateId(manifest.template)) {
			issue(issues, 'template', `kind 为 ${manifest.kind} 的插件必须声明合法的 template`);
		}
	} else if (manifest.template !== undefined && !isTemplateId(manifest.template)) {
		issue(issues, 'template', 'template 必须是合法模板标识');
	}
	if (typeof manifest.version !== 'string' || !SEMVER.test(manifest.version)) {
		issue(issues, 'version', 'version 必须是合法的 x.y.z 语义化版本');
	}
	for (const field of ['displayName', 'description', 'author', 'homepage'] as const) {
		if (manifest[field] !== undefined && typeof manifest[field] !== 'string') {
			issue(issues, field, '必须是字符串');
		}
	}
	if (manifest.engines !== undefined) {
		if (!isRecord(manifest.engines)) {
			issue(issues, 'engines', '必须是对象');
		} else {
			for (const [key, range] of Object.entries(manifest.engines)) {
				if (typeof range !== 'string')
					issue(issues, `engines.${key}`, '必须是版本范围字符串');
			}
		}
	}
	if (manifest.permissions !== undefined) {
		if (!Array.isArray(manifest.permissions)) {
			issue(issues, 'permissions', '必须是权限名称数组');
		} else {
			for (const permission of manifest.permissions) {
				if (
					typeof permission !== 'string' ||
					!KNOWN_PERMISSIONS.includes(permission as PluginPermission)
				) {
					issue(issues, 'permissions', `未知权限 "${String(permission)}"`);
				}
			}
		}
	}
	if (manifest.activationEvents !== undefined) {
		if (!Array.isArray(manifest.activationEvents)) {
			issue(issues, 'activationEvents', '必须是激活事件数组');
		} else {
			for (const event of manifest.activationEvents) {
				if (typeof event !== 'string' || (event !== '*' && !event.startsWith('on'))) {
					issue(issues, 'activationEvents', `未知激活事件 "${String(event)}"`);
				}
			}
		}
	}
	validateStringRecord(manifest.dependencies, 'dependencies', issues);
	validateStringRecord(manifest.optionalDependencies, 'optionalDependencies', issues);
	validateStringRecord(manifest.entries, 'entries', issues);

	if (manifest.contributes !== undefined) {
		if (!isRecord(manifest.contributes)) {
			issue(issues, 'contributes', '必须是对象');
		} else {
			for (const [point, contributions] of Object.entries(manifest.contributes)) {
				if (!EXTENSION_POINTS.includes(point as ExtensionPointId)) {
					issue(issues, `contributes.${point}`, '未知扩展点，已忽略', 'warning');
					continue;
				}
				if (!Array.isArray(contributions)) {
					issue(issues, `contributes.${point}`, '必须是贡献数组');
					continue;
				}
				const seen = new Set<string>();
				for (const [index, contribution] of contributions.entries()) {
					const path = `contributes.${point}[${index}]`;
					if (!isRecord(contribution)) {
						issue(issues, path, '贡献项必须是对象');
						continue;
					}
					const key = contributionKey(point as ExtensionPointId, contribution);
					if (key === null) {
						issue(
							issues,
							path,
							`缺少必填的 "${point === 'inspector.fields' ? 'type' : 'id'}"`
						);
					} else if (seen.has(key)) {
						issue(issues, path, `贡献 id/type "${key}" 重复`);
					} else {
						seen.add(key);
					}
					if (point === 'settings') {
						const schema = contribution.schema;
						if (!isRecord(schema) || !isRecord(schema.properties)) {
							issue(
								issues,
								`${path}.schema`,
								'settings 贡献必须带 schema.properties'
							);
						} else {
							for (const [property, propertySchema] of Object.entries(
								schema.properties
							)) {
								if (!isRecord(propertySchema)) {
									issue(
										issues,
										`${path}.schema.properties.${property}`,
										'字段 schema 必须是对象'
									);
								} else if (
									typeof propertySchema.type !== 'string' ||
									!['string', 'number', 'boolean', 'select', 'custom'].includes(
										propertySchema.type
									)
								) {
									issue(
										issues,
										`${path}.schema.properties.${property}.type`,
										'不支持的字段类型'
									);
								} else if (
									propertySchema.type === 'custom' &&
									(typeof propertySchema.fieldType !== 'string' ||
										propertySchema.fieldType.length === 0)
								) {
									issue(
										issues,
										`${path}.schema.properties.${property}.fieldType`,
										'custom 字段必须声明 fieldType（对应 inspector.fields 的 type）'
									);
								}
							}
						}
					}
					if (point === 'runtime.commandGroups' && contribution.commands !== undefined) {
						if (!Array.isArray(contribution.commands)) {
							issue(issues, `${path}.commands`, '指令组 commands 必须是数组');
						} else {
							const commandIds = new Set<string>();
							for (const [commandIndex, command] of contribution.commands.entries()) {
								const commandPath = `${path}.commands[${commandIndex}]`;
								if (!isRecord(command)) {
									issue(issues, commandPath, '指令贡献必须是对象');
									continue;
								}
								if (typeof command.id !== 'string' || command.id.length === 0) {
									issue(issues, `${commandPath}.id`, '指令必须声明 id');
								} else if (commandIds.has(command.id)) {
									issue(
										issues,
										`${commandPath}.id`,
										`指令 id "${command.id}" 重复`
									);
								} else {
									commandIds.add(command.id);
								}
							}
						}
					}
					if (point === 'menus' && typeof contribution.slot !== 'string') {
						issue(issues, `${path}.slot`, 'menus 贡献必须声明 slot');
					}
					if (
						point === 'views' &&
						contribution.component !== undefined &&
						typeof contribution.component !== 'string'
					) {
						issue(
							issues,
							`${path}.component`,
							'声明式视图不能携带代码组件，请在 activate 中注册',
							'warning'
						);
					}
				}
			}
		}
	}

	return { ok: !issues.some((entry) => entry.severity === 'error'), issues };
}

export function contributionKey(point: ExtensionPointId, contribution: unknown): string | null {
	if (!isRecord(contribution)) return null;
	if (point === 'inspector.fields') {
		const type = contribution.type;
		return typeof type === 'string' && type.length > 0 ? type : null;
	}
	const id = contribution.id;
	if (typeof id === 'string' && id.length > 0) return id;
	if (OPTIONAL_ID_POINTS.includes(point)) return null;
	return null;
}

export function validateEngines(
	manifest: PluginManifest,
	versions: { editor?: string; core?: string; pluginApi?: string }
): ManifestIssue[] {
	const issues: ManifestIssue[] = [];
	const engines = manifest.engines ?? {};
	const checks: Array<[keyof PluginEngines, string | undefined]> = [
		['editor', versions.editor],
		['core', versions.core],
		['pluginApi', versions.pluginApi]
	];
	for (const [engine, current] of checks) {
		const range = engines[engine];
		if (!range || !current) continue;
		if (!satisfiesVersion(current, range)) {
			issue(issues, `engines.${engine}`, `需要 ${range}，当前为 ${current}`);
		}
	}
	return issues;
}

export function parseVersion(
	input: string
): { major: number; minor: number; patch: number; prerelease: string } | null {
	const match = SEMVER.exec(input.trim());
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
		prerelease: match[4] ?? ''
	};
}

function comparePrerelease(left: string, right: string): number {
	if (left === right) return 0;
	if (left === '') return 1;
	if (right === '') return -1;
	const leftParts = left.split('.');
	const rightParts = right.split('.');
	const length = Math.max(leftParts.length, rightParts.length);
	for (let index = 0; index < length; index++) {
		const a = leftParts[index];
		const b = rightParts[index];
		if (a === undefined) return -1;
		if (b === undefined) return 1;
		const aNumeric = /^\d+$/.test(a);
		const bNumeric = /^\d+$/.test(b);
		if (aNumeric && bNumeric) {
			const diff = Number(a) - Number(b);
			if (diff !== 0) return diff < 0 ? -1 : 1;
		} else if (aNumeric) {
			return -1;
		} else if (bNumeric) {
			return 1;
		} else if (a !== b) {
			return a < b ? -1 : 1;
		}
	}
	return 0;
}

export function compareVersions(
	left: { major: number; minor: number; patch: number; prerelease: string },
	right: { major: number; minor: number; patch: number; prerelease: string }
): number {
	for (const key of ['major', 'minor', 'patch'] as const) {
		const diff = left[key] - right[key];
		if (diff !== 0) return diff < 0 ? -1 : 1;
	}
	return comparePrerelease(left.prerelease, right.prerelease);
}

interface LooseVersion {
	major: number;
	minor: number | null;
	patch: number | null;
	prerelease: string;
}

function parseLoose(input: string): LooseVersion | null {
	const match =
		/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(input);
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: match[2] === undefined ? null : Number(match[2]),
		patch: match[3] === undefined ? null : Number(match[3]),
		prerelease: match[4] ?? ''
	};
}

function fillVersion(version: LooseVersion): {
	major: number;
	minor: number;
	patch: number;
	prerelease: string;
} {
	return {
		major: version.major,
		minor: version.minor ?? 0,
		patch: version.patch ?? 0,
		prerelease: version.prerelease
	};
}

function upperBound(
	version: LooseVersion,
	operator: '^' | '~'
): { major: number; minor: number; patch: number; prerelease: string } {
	if (operator === '~') {
		if (version.minor === null)
			return { major: version.major + 1, minor: 0, patch: 0, prerelease: '' };
		return { major: version.major, minor: version.minor + 1, patch: 0, prerelease: '' };
	}
	if (version.major > 0) return { major: version.major + 1, minor: 0, patch: 0, prerelease: '' };
	if (version.minor === null) return { major: 1, minor: 0, patch: 0, prerelease: '' };
	if (version.minor > 0) return { major: 0, minor: version.minor + 1, patch: 0, prerelease: '' };
	return { major: 0, minor: 0, patch: (version.patch ?? 0) + 1, prerelease: '' };
}

function matchComparator(
	current: { major: number; minor: number; patch: number; prerelease: string },
	token: string
): boolean {
	if (token === '*' || token === 'x' || token === 'X') return true;
	const match = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(token);
	if (!match) return false;
	const operator = match[1] ?? '=';
	const loose = parseLoose(match[2]);
	if (!loose) return false;
	const base = fillVersion(loose);
	const partial = loose.minor === null || loose.patch === null;
	switch (operator) {
		case '^':
		case '~': {
			if (compareVersions(current, base) < 0) return false;
			return compareVersions(current, upperBound(loose, operator)) < 0;
		}
		case '>=':
			return compareVersions(current, base) >= 0;
		case '>':
			return compareVersions(current, base) > 0;
		case '<=':
			return compareVersions(current, base) <= 0;
		case '<':
			return compareVersions(current, base) < 0;
		default: {
			if (!partial) return compareVersions(current, base) === 0;
			if (compareVersions(current, base) < 0) return false;
			const upper = {
				major: loose.minor === null ? loose.major + 1 : loose.major,
				minor: loose.minor === null ? 0 : loose.minor + 1,
				patch: 0,
				prerelease: ''
			};
			return compareVersions(current, upper) < 0;
		}
	}
}

export function satisfiesVersion(version: string, range: string): boolean {
	const current = parseVersion(version);
	if (!current) return false;
	const alternatives = range
		.split('||')
		.map((part) => part.trim())
		.filter((part) => part.length > 0);
	if (alternatives.length === 0) return false;
	return alternatives.some((alternative) =>
		alternative.split(/\s+/).every((token) => matchComparator(current, token))
	);
}

export interface CommandApi {
	register(command: CommandContribution): Disposable;
	execute(id: string, args?: unknown): Promise<unknown>;
	has(id: string): boolean;
}

export interface ViewsApi {
	register(view: ViewContribution): Disposable;
	list(): readonly ViewContribution[];
}

export interface InspectorApi {
	fields: {
		register(field: InspectorField): Disposable;
	};
	sections: {
		register(section: InspectorSectionContribution): Disposable;
	};
}

export interface MenusApi {
	contribute(slot: string, item: Omit<MenuContribution, 'slot'> & { slot?: string }): Disposable;
}

export interface StatusBarApi {
	contribute(item: StatusBarContribution): Disposable;
}

export interface SettingsApi {
	register(setting: SettingsContribution): Disposable;
	get<T = Record<string, unknown>>(settingId: string): T;
}

export interface PluginStorage {
	get<T = unknown>(key: string): Promise<T | undefined>;
	set(key: string, value: unknown): Promise<void>;
	delete(key: string): Promise<void>;
	keys(): Promise<string[]>;
}

export interface PluginI18n {
	t(key: string, params?: Record<string, unknown>): string;
	addMessages(locale: string, messages: Record<string, string>): Disposable;
}

export interface PluginUi {
	notify(message: string, level?: 'info' | 'success' | 'warning' | 'error'): void;
}

export interface PluginLogger {
	info(...args: unknown[]): void;
	warn(...args: unknown[]): void;
	error(...args: unknown[]): void;
}

export interface PluginInfo {
	readonly id: string;
	readonly kind: PluginKind;
	readonly template?: string;
	readonly version: string;
	readonly displayName: string;
	readonly description?: string;
	readonly builtin: boolean;
	readonly source: string;
	readonly permissions: readonly PluginPermission[];
}

export interface PluginEventMap {
	'project:opened': { name: string; path: string; template?: string };
	'project:closed': Record<string, never>;
	'project:saved': { name: string; path: string };
	'command:executed': { commandId: string; pluginId: string };
	'settings:changed': { settingId: string; key: string; value: unknown };
	[event: string]: unknown;
}

export interface PluginContext {
	readonly plugin: PluginInfo;
	readonly signal: AbortSignal;
	readonly core: CoreFacade;
	readonly commands: CommandApi;
	readonly views: ViewsApi;
	readonly inspector: InspectorApi;
	readonly menus: MenusApi;
	readonly statusBar: StatusBarApi;
	readonly settings: SettingsApi;
	readonly storage: PluginStorage;
	readonly i18n: PluginI18n;
	readonly ui: PluginUi;
	readonly log: PluginLogger;
	register<K extends ExtensionPointId>(point: K, contribution: ContributionOf<K>): Disposable;
	on<K extends keyof PluginEventMap & string>(
		event: K,
		listener: (payload: PluginEventMap[K]) => void
	): Disposable;
	on(event: string, listener: (payload: unknown) => void): Disposable;
	dispose(): void;
	readonly disposed: boolean;
}

export interface PluginDefinition {
	activate?: (ctx: PluginContext) => void | Promise<void>;
	deactivate?: (ctx: PluginContext) => void | Promise<void>;
	[key: string]: unknown;
}

export function definePlugin(definition: PluginDefinition): PluginDefinition {
	return definition;
}

export function isPluginDefinition(value: unknown): value is PluginDefinition {
	if (!value || typeof value !== 'object') return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.activate === 'function' ||
		typeof candidate.deactivate === 'function' ||
		Object.keys(candidate).length === 0
	);
}
