/* oxlint-disable eslint/no-await-in-loop -- 插件生命周期、依赖激活与级联停用必须按依赖顺序串行 */
import {
	CapabilityError,
	EXTENSION_POINTS,
	PLUGIN_API_VERSION,
	Scope,
	satisfiesVersion,
	validateEngines,
	validateManifest,
	type CapabilityGuard,
	type CommandContribution,
	type ContributionOf,
	type CoreFacade,
	type Disposable,
	type ExtensionPointId,
	type InspectorField,
	type InspectorSectionContribution,
	type ManifestIssue,
	type PluginContext,
	type PluginDefinition,
	type PluginEngines,
	type PluginEventMap,
	type PluginInfo,
	type PluginManifest,
	type PluginPermission,
	type SettingsContribution,
	type StatusBarContribution,
	type ViewContribution
} from '@open-yami/plugin-sdk';
import { ExtensionRegistry, type ContributionRecord } from './registry';

export type PluginState =
	| 'inactive'
	| 'activating'
	| 'active'
	| 'deactivating'
	| 'failed'
	| 'incompatible';

export interface PluginDiagnostic {
	severity: 'error' | 'warning';
	message: string;
	path?: string;
}

export interface PluginSource {
	manifest: unknown;
	load?: () => unknown;
	builtin?: boolean;
	source?: string;
	enabled?: boolean;
}

export interface PluginStorageBackend {
	load(
		pluginId: string
	): Promise<Record<string, unknown> | undefined> | Record<string, unknown> | undefined;
	save(pluginId: string, data: Record<string, unknown>): Promise<void> | void;
	remove?(pluginId: string): Promise<void> | void;
}

export type PluginNotifyLevel = 'info' | 'success' | 'warning' | 'error';

export interface PluginHostOptions {
	editorVersion?: string;
	coreVersion?: string;
	createCore?: (info: PluginInfo, guard: CapabilityGuard) => CoreFacade;
	storage?: PluginStorageBackend;
	getLocale?: () => string;
	resolveMessage?: (pluginId: string, locale: string, key: string) => string | undefined;
	notify?: (pluginId: string, message: string, level: PluginNotifyLevel) => void;
	log?: (level: 'info' | 'warn' | 'error', message: string, error?: unknown) => void;
}

export type PluginHostErrorCode =
	| 'INVALID_MANIFEST'
	| 'DUPLICATE_PLUGIN'
	| 'PLUGIN_NOT_FOUND'
	| 'PLUGIN_UNAVAILABLE'
	| 'MISSING_DEPENDENCY'
	| 'DEPENDENCY_VERSION'
	| 'DEPENDENCY_CYCLE'
	| 'LOAD_FAILED'
	| 'INVALID_MODULE'
	| 'ACTIVATION_FAILED'
	| 'UNKNOWN_COMMAND'
	| 'COMMAND_NOT_IMPLEMENTED'
	| 'SETTING_NOT_FOUND'
	| 'INVALID_SETTING'
	| 'HAS_DEPENDENTS';

export class PluginHostError extends Error {
	readonly code: PluginHostErrorCode;
	readonly pluginId: string | undefined;

	constructor(
		code: PluginHostErrorCode,
		message: string,
		pluginId?: string,
		options?: { cause?: unknown }
	) {
		super(message, options);
		this.name = 'PluginHostError';
		this.code = code;
		this.pluginId = pluginId;
	}
}

export interface PluginRecordSnapshot {
	id: string;
	kind: string;
	template: string;
	version: string;
	displayName: string;
	description: string;
	author: string;
	builtin: boolean;
	source: string;
	enabled: boolean;
	state: PluginState;
	error: string | null;
	diagnostics: PluginDiagnostic[];
	dependencies: Record<string, string>;
	optionalDependencies: Record<string, string>;
	activationEvents: string[];
	permissions: string[];
	contributes: Record<string, number>;
	loaded: boolean;
}

export interface HostChange {
	type: 'registered' | 'unregistered' | 'enabled' | 'state' | 'reload' | 'settings' | 'reset';
	pluginId?: string;
}

interface PluginListener {
	pluginId: string;
	event: string;
	listener: (payload: unknown) => void | Promise<void>;
}

interface PluginRecord {
	manifest: PluginManifest;
	info: PluginInfo;
	load?: () => unknown;
	builtin: boolean;
	source: string;
	enabled: boolean;
	state: PluginState;
	error: string | null;
	diagnostics: PluginDiagnostic[];
	hasModule: boolean;
	module: unknown;
	definition: PluginDefinition | null;
	ctx: PluginContext | null;
	scope: Scope | null;
	abort: AbortController | null;
	core: CoreFacade | null;
	messages: Map<string, Record<string, string>>;
	data: Record<string, unknown>;
	settings: Record<string, Record<string, unknown>>;
	declarative: Disposable[];
	pending: Promise<void> | null;
}

class HostCapabilityGuard implements CapabilityGuard {
	private readonly granted: ReadonlySet<string>;
	private readonly pluginId: string;

	constructor(pluginId: string, permissions: readonly string[]) {
		this.pluginId = pluginId;
		this.granted = new Set(permissions);
	}

	has(permission: string): boolean {
		return this.granted.has(permission);
	}

	require(permission: string, detail?: string): void {
		if (this.granted.has(permission)) return;
		throw new CapabilityError(permission, this.pluginId, detail);
	}
}

export class MemoryStorageBackend implements PluginStorageBackend {
	private readonly entries = new Map<string, Record<string, unknown>>();

	load(pluginId: string): Record<string, unknown> | undefined {
		const value = this.entries.get(pluginId);
		return value ? structuredClone(value) : undefined;
	}

	save(pluginId: string, data: Record<string, unknown>): void {
		this.entries.set(pluginId, structuredClone(data));
	}

	remove(pluginId: string): void {
		this.entries.delete(pluginId);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asStringRecord(value: unknown): Record<string, string> {
	if (!isRecord(value)) return {};
	const result: Record<string, string> = {};
	for (const [key, entry] of Object.entries(value)) {
		if (typeof entry === 'string') result[key] = entry;
	}
	return result;
}

function asStringArray(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((entry): entry is string => typeof entry === 'string');
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : formatValue(error);
}

function formatValue(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint')
		return String(value);
	try {
		return JSON.stringify(value) ?? Object.prototype.toString.call(value);
	} catch {
		return Object.prototype.toString.call(value);
	}
}

function stableClone<T>(value: T): T {
	try {
		return structuredClone(value);
	} catch {
		return value;
	}
}

export class PluginHost {
	readonly registry = new ExtensionRegistry();
	private readonly options: PluginHostOptions;
	private readonly records = new Map<string, PluginRecord>();
	private readonly listeners = new Set<PluginListener>();
	private readonly changeListeners = new Set<(change: HostChange) => void>();
	private readonly storage: PluginStorageBackend;

	constructor(options: PluginHostOptions = {}) {
		this.options = options;
		this.storage = options.storage ?? new MemoryStorageBackend();
	}

	versions(): { editor: string; core: string; pluginApi: string } {
		return {
			editor: this.options.editorVersion ?? '0.0.0',
			core: this.options.coreVersion ?? '0.0.0',
			pluginApi: PLUGIN_API_VERSION
		};
	}

	async addSource(source: PluginSource): Promise<PluginRecordSnapshot> {
		const rawManifest = source.manifest;
		if (
			!isRecord(rawManifest) ||
			typeof rawManifest.id !== 'string' ||
			rawManifest.id.length === 0
		) {
			throw new PluginHostError('INVALID_MANIFEST', '插件 manifest 必须是带 id 的对象');
		}
		const id = rawManifest.id;
		if (this.records.has(id)) {
			throw new PluginHostError('DUPLICATE_PLUGIN', `插件 "${id}" 已注册`, id);
		}
		const validated = validateManifest(rawManifest);
		const manifest = rawManifest as unknown as PluginManifest;
		const normalizedEngines: PluginEngines = isRecord(manifest.engines)
			? (manifest.engines as PluginEngines)
			: {};
		const engineIssues = validateEngines(
			{ ...manifest, engines: normalizedEngines },
			this.versions()
		);
		const allIssues: ManifestIssue[] = [...validated.issues, ...engineIssues];
		const diagnostics: PluginDiagnostic[] = allIssues.map((entry) => ({
			severity: entry.severity,
			message: entry.path ? `${entry.path}: ${entry.message}` : entry.message,
			path: entry.path || undefined
		}));
		const incompatible = diagnostics.some((entry) => entry.severity === 'error');

		const stored = await this.loadStored(id);
		const data = isRecord(stored.data) ? stableClone(stored.data) : {};
		const settings: Record<string, Record<string, unknown>> = {};
		if (isRecord(stored.settings)) {
			for (const [settingId, values] of Object.entries(stored.settings)) {
				if (isRecord(values)) settings[settingId] = stableClone(values);
			}
		}
		const permissions = asStringArray(manifest.permissions) as PluginPermission[];
		const info: PluginInfo = {
			id,
			kind: manifest.kind,
			template: typeof manifest.template === 'string' ? manifest.template : undefined,
			version: typeof manifest.version === 'string' ? manifest.version : '0.0.0',
			displayName:
				typeof manifest.displayName === 'string' && manifest.displayName.length > 0
					? manifest.displayName
					: id,
			description:
				typeof manifest.description === 'string' ? manifest.description : undefined,
			builtin: source.builtin === true,
			source: source.source ?? 'unknown',
			permissions
		};
		const record: PluginRecord = {
			manifest,
			info,
			load: source.load,
			builtin: source.builtin === true,
			source: source.source ?? 'unknown',
			enabled: source.enabled !== false,
			state: incompatible ? 'incompatible' : 'inactive',
			error: incompatible
				? diagnostics.find((entry) => entry.severity === 'error')!.message
				: null,
			diagnostics,
			hasModule: false,
			module: undefined,
			definition: null,
			ctx: null,
			scope: null,
			abort: null,
			core: null,
			messages: new Map(),
			data,
			settings,
			declarative: [],
			pending: null
		};
		this.records.set(id, record);
		if (!incompatible) {
			try {
				record.declarative = this.buildDeclarative(record);
			} catch (error) {
				record.diagnostics.push({
					severity: 'error',
					message: `声明式贡献注册失败: ${messageOf(error)}`
				});
				record.state = 'incompatible';
				record.error = messageOf(error);
			}
		}
		this.emitChange({ type: 'registered', pluginId: id });
		return this.snapshot(record);
	}

	has(id: string): boolean {
		return this.records.has(id);
	}

	get(id: string): PluginRecordSnapshot | undefined {
		const record = this.records.get(id);
		return record ? this.snapshot(record) : undefined;
	}

	list(): PluginRecordSnapshot[] {
		return [...this.records.values()].map((record) => this.snapshot(record));
	}

	subscribe(listener: (change: HostChange) => void): Disposable {
		this.changeListeners.add(listener);
		return {
			dispose: () => {
				this.changeListeners.delete(listener);
			}
		};
	}

	async activate(id: string): Promise<void> {
		const record = this.requireRecord(id);
		await this.ensureActive(record, [id]);
	}

	async deactivate(id: string): Promise<void> {
		const record = this.requireRecord(id);
		if (record.state === 'activating' && record.pending) {
			try {
				await record.pending;
			} catch {
				/* activation failure already recorded on the plugin */
			}
		}
		if (record.state !== 'active') return;
		const dependents = this.collectActiveDependents(id);
		for (const dependent of dependents) {
			if (dependent.state === 'active' || dependent.state === 'activating') {
				await this.deactivate(dependent.info.id);
			}
		}
		await this.deactivateRecord(record);
	}

	async setEnabled(id: string, enabled: boolean): Promise<void> {
		const record = this.requireRecord(id);
		if (record.enabled === enabled) return;
		if (!enabled) {
			if (
				record.state === 'active' ||
				record.state === 'activating' ||
				record.state === 'failed'
			) {
				await this.deactivate(id);
			}
			record.enabled = false;
			record.error = null;
			this.removeDeclarative(record);
			if (record.state !== 'incompatible') record.state = 'inactive';
		} else {
			record.enabled = true;
			record.error = null;
			if (record.state !== 'incompatible') {
				try {
					record.declarative = this.buildDeclarative(record);
					record.state = 'inactive';
				} catch (error) {
					record.diagnostics.push({
						severity: 'error',
						message: `声明式贡献注册失败: ${messageOf(error)}`
					});
					record.state = 'incompatible';
					record.error = messageOf(error);
				}
			}
		}
		this.emitChange({ type: 'enabled', pluginId: id });
	}

	async reload(id: string): Promise<void> {
		const record = this.requireRecord(id);
		const shouldActivate = record.state === 'active' || record.state === 'failed';
		const dependents = this.collectActiveDependents(id);
		if (record.state === 'active' || record.state === 'activating') {
			await this.deactivate(id);
		} else if (record.state === 'failed') {
			record.ctx = null;
			record.scope = null;
			record.definition = null;
			record.state = 'inactive';
			record.error = null;
			this.refreshDeclarative(record);
			this.emitChange({ type: 'state', pluginId: id });
		}
		if (!shouldActivate) return;
		if (!record.enabled || record.state === 'incompatible') return;
		await this.activate(id);
		await this.reactivateDependents(dependents);
	}

	async hotReload(id: string, module: unknown): Promise<void> {
		const record = this.records.get(id);
		if (!record) {
			this.log('warn', `[yami] hot reload for unknown plugin "${id}" ignored`);
			return;
		}
		const wasActive =
			record.state === 'active' || record.state === 'activating' || record.state === 'failed';
		const dependents = this.collectActiveDependents(id);
		record.module = module;
		record.hasModule = true;
		this.emitChange({ type: 'reload', pluginId: id });
		if (!wasActive) return;
		if (record.state === 'active' || record.state === 'activating') {
			await this.deactivate(id);
		} else {
			record.state = 'inactive';
			record.error = null;
			this.refreshDeclarative(record);
		}
		if (!record.enabled || (record.state as PluginState) === 'incompatible') return;
		await this.activate(id);
		await this.reactivateDependents(dependents);
	}

	async updateManifest(
		id: string,
		manifest: unknown,
		options: { load?: () => unknown } = {}
	): Promise<PluginRecordSnapshot> {
		const record = this.requireRecord(id);
		if (!isRecord(manifest) || manifest.id !== id) {
			throw new PluginHostError('INVALID_MANIFEST', '更新 manifest 必须保留原插件 id', id);
		}
		const wasActive = record.state === 'active' || record.state === 'activating';
		const dependents = this.collectActiveDependents(id);
		if (record.state === 'active' || record.state === 'activating') await this.deactivate(id);
		const next = manifest as unknown as PluginManifest;
		const validated = validateManifest(next);
		const normalizedEngines: PluginEngines = isRecord(next.engines)
			? (next.engines as PluginEngines)
			: {};
		const engineIssues = validateEngines(
			{ ...next, engines: normalizedEngines },
			this.versions()
		);
		const diagnostics: PluginDiagnostic[] = [...validated.issues, ...engineIssues].map(
			(entry) => ({
				severity: entry.severity,
				message: entry.path ? `${entry.path}: ${entry.message}` : entry.message,
				path: entry.path || undefined
			})
		);
		const incompatible = diagnostics.some((entry) => entry.severity === 'error');
		record.manifest = next;
		record.diagnostics = diagnostics;
		record.error = incompatible
			? (diagnostics.find((entry) => entry.severity === 'error')?.message ?? null)
			: null;
		record.info = {
			...record.info,
			kind: next.kind,
			template: typeof next.template === 'string' ? next.template : undefined,
			version: typeof next.version === 'string' ? next.version : '0.0.0',
			displayName:
				typeof next.displayName === 'string' && next.displayName.length > 0
					? next.displayName
					: id,
			description: typeof next.description === 'string' ? next.description : undefined,
			permissions: asStringArray(next.permissions) as PluginPermission[]
		};
		record.state = incompatible ? 'incompatible' : 'inactive';
		this.removeDeclarative(record);
		if (!incompatible && record.enabled) this.refreshDeclarative(record);
		if (options.load) {
			record.load = options.load;
			record.hasModule = false;
			record.module = undefined;
			record.definition = null;
		}
		this.emitChange({ type: 'reload', pluginId: id });
		if (wasActive && record.enabled && record.state !== 'incompatible') {
			await this.activate(id);
		}
		await this.reactivateDependents(dependents);
		return this.snapshot(record);
	}

	async uninstall(id: string, options: { force?: boolean } = {}): Promise<void> {
		const record = this.requireRecord(id);
		const dependents = [...this.records.values()].filter(
			(candidate) =>
				candidate.info.id !== id && id in asStringRecord(candidate.manifest.dependencies)
		);
		if (dependents.length > 0 && options.force !== true) {
			throw new PluginHostError(
				'HAS_DEPENDENTS',
				`插件 "${id}" 仍被 ${dependents.map((entry) => entry.info.id).join(', ')} 依赖`,
				id
			);
		}
		if (options.force === true) {
			for (const dependent of dependents) {
				await this.uninstall(dependent.info.id, { force: true });
			}
		}
		if (record.state === 'active' || record.state === 'activating') await this.deactivate(id);
		this.removeDeclarative(record);
		this.registry.removePlugin(id, 'all');
		this.records.delete(id);
		try {
			await this.storage.remove?.(id);
		} catch (error) {
			this.log('warn', `[yami] failed to remove plugin storage for "${id}"`, error);
		}
		this.emitChange({ type: 'unregistered', pluginId: id });
	}

	async fireActivationEvent(event: string): Promise<void> {
		const targets = [...this.records.values()].filter(
			(record) =>
				record.enabled &&
				record.state === 'inactive' &&
				this.matchesActivationEvent(record, event)
		);
		const results = await Promise.allSettled(
			targets.map((record) => this.activate(record.info.id))
		);
		for (const [index, result] of results.entries()) {
			if (result.status === 'rejected') {
				this.log(
					'warn',
					`[yami] activation failed for "${targets[index].info.id}" on event "${event}"`,
					result.reason
				);
			}
		}
	}

	async executeCommand(id: string, args?: unknown): Promise<unknown> {
		const initial = this.registry.get('commands', id);
		if (!initial) {
			throw new PluginHostError('UNKNOWN_COMMAND', `未知命令: ${id}`);
		}
		const pluginId = initial.pluginId;
		const record = this.requireRecord(pluginId);
		if (record.state !== 'active') {
			await this.activate(pluginId);
		}
		const live = this.registry.get('commands', id);
		const command = live?.contribution;
		if (!command || typeof command.run !== 'function') {
			throw new PluginHostError(
				'COMMAND_NOT_IMPLEMENTED',
				`命令 "${id}" 尚未提供处理函数`,
				pluginId
			);
		}
		const payload = { commandId: id, pluginId, args };
		this.dispatch('command:before', payload);
		try {
			const result = await command.run(args);
			this.dispatch('command:after', { ...payload, result });
			this.dispatch('command:executed', { commandId: id, pluginId });
			return result;
		} catch (error) {
			this.dispatch('command:error', { ...payload, error });
			throw error;
		}
	}

	emit<K extends keyof PluginEventMap & string>(event: K, payload: PluginEventMap[K]): void {
		this.dispatch(event, payload);
	}

	getSettingValues<T = Record<string, unknown>>(pluginId: string, settingId: string): T {
		const contribution = this.registry.get('settings', settingId);
		if (!contribution || contribution.pluginId !== pluginId) {
			throw new PluginHostError('SETTING_NOT_FOUND', `未知设置项: ${settingId}`, pluginId);
		}
		return this.collectSettingValues(contribution, settingId) as T;
	}

	private readSettingValues(settingId: string): Record<string, unknown> {
		const contribution = this.registry.get('settings', settingId);
		if (!contribution) {
			throw new PluginHostError('SETTING_NOT_FOUND', `未知设置项: ${settingId}`);
		}
		return this.collectSettingValues(contribution, settingId);
	}

	private collectSettingValues(
		contribution: ContributionRecord<SettingsContribution>,
		settingId: string
	): Record<string, unknown> {
		const record = this.requireRecord(contribution.pluginId);
		const values: Record<string, unknown> = {};
		const properties = contribution.contribution.schema?.properties ?? {};
		for (const [key, property] of Object.entries(properties)) {
			if (property.default !== undefined) values[key] = stableClone(property.default);
		}
		Object.assign(values, record.settings[settingId] ?? {});
		return values;
	}

	async setSettingValue(
		pluginId: string,
		settingId: string,
		key: string,
		value: unknown
	): Promise<void> {
		const contribution = this.registry.get('settings', settingId);
		if (!contribution || contribution.pluginId !== pluginId) {
			throw new PluginHostError('SETTING_NOT_FOUND', `未知设置项: ${settingId}`, pluginId);
		}
		const property = contribution.contribution.schema?.properties?.[key];
		if (!property) {
			throw new PluginHostError(
				'INVALID_SETTING',
				`设置项 "${settingId}" 没有字段 "${key}"`,
				pluginId
			);
		}
		const valid = this.validateSettingValue(property, value);
		if (!valid) {
			throw new PluginHostError(
				'INVALID_SETTING',
				`设置值 ${String(value)} 不符合 "${settingId}.${key}" 的类型 ${property.type}`,
				pluginId
			);
		}
		const record = this.requireRecord(pluginId);
		record.settings[settingId] = { ...record.settings[settingId], [key]: value };
		await this.persist(record);
		this.emitChange({ type: 'settings', pluginId });
		this.dispatch('settings:changed', { settingId, key, value }, pluginId);
	}

	async dispose(): Promise<void> {
		for (const record of Array.from(this.records.values())) {
			if (record.state === 'active' || record.state === 'activating') {
				try {
					await this.deactivate(record.info.id);
				} catch (error) {
					this.log(
						'warn',
						`[yami] failed to deactivate "${record.info.id}" during dispose`,
						error
					);
				}
			}
			this.removeDeclarative(record);
		}
		this.listeners.clear();
		this.changeListeners.clear();
		this.emitChange({ type: 'reset' });
	}

	private matchesActivationEvent(record: PluginRecord, event: string): boolean {
		const events = asStringArray(record.manifest.activationEvents);
		for (const candidate of events) {
			if (candidate === '*' || candidate === event) return true;
			if (candidate.endsWith(':*') && event.startsWith(candidate.slice(0, -1))) return true;
		}
		return false;
	}

	private validateSettingValue(
		property: SettingsContribution['schema']['properties'][string],
		value: unknown
	): boolean {
		switch (property.type) {
			case 'string':
				return typeof value === 'string';
			case 'number':
				if (typeof value !== 'number' || !Number.isFinite(value)) return false;
				if (property.minimum !== undefined && value < property.minimum) return false;
				if (property.maximum !== undefined && value > property.maximum) return false;
				return true;
			case 'boolean':
				return typeof value === 'boolean';
			case 'select': {
				const options = property.options;
				if (Array.isArray(options) && options.length > 0) {
					return options.some((option) => option.value === value);
				}
				return ['string', 'number', 'boolean'].includes(typeof value);
			}
			case 'custom':
				return true;
			default:
				return false;
		}
	}

	private async ensureActive(record: PluginRecord, stack: string[]): Promise<void> {
		if (record.state === 'active') return;
		if (record.state === 'activating' && record.pending) return record.pending;
		if (record.state === 'incompatible') {
			throw new PluginHostError(
				'PLUGIN_UNAVAILABLE',
				`插件 "${record.info.id}" 与当前编辑器不兼容: ${record.error ?? '未知原因'}`,
				record.info.id
			);
		}
		if (!record.enabled) {
			throw new PluginHostError(
				'PLUGIN_UNAVAILABLE',
				`插件 "${record.info.id}" 已停用`,
				record.info.id
			);
		}
		record.state = 'activating';
		record.error = null;
		this.emitChange({ type: 'state', pluginId: record.info.id });
		const pending = this.doActivate(record, stack);
		record.pending = pending;
		try {
			await pending;
		} finally {
			if (record.pending === pending) record.pending = null;
		}
	}

	private async doActivate(record: PluginRecord, stack: string[]): Promise<void> {
		const id = record.info.id;
		try {
			await this.activateDependencies(record, stack);
		} catch (error) {
			throw await this.failActivation(
				record,
				error instanceof PluginHostError
					? error
					: new PluginHostError(
							'ACTIVATION_FAILED',
							`依赖激活失败: ${messageOf(error)}`,
							id,
							{
								cause: error
							}
						)
			);
		}

		let moduleValue = record.module;
		if (!record.hasModule) {
			try {
				moduleValue = record.load ? await record.load() : { default: {} };
				record.hasModule = true;
				record.module = moduleValue;
			} catch (error) {
				throw await this.failActivation(
					record,
					new PluginHostError(
						'LOAD_FAILED',
						`加载插件 "${id}" 失败: ${messageOf(error)}`,
						id,
						{
							cause: error
						}
					)
				);
			}
		}
		const definition = this.normalizeDefinition(moduleValue, id);
		const scope = new Scope();
		const abort = new AbortController();
		record.scope = scope;
		record.abort = abort;
		const ctx = this.createContext(record, scope, abort.signal);
		record.ctx = ctx;
		record.definition = definition;
		try {
			await definition.activate?.(ctx);
		} catch (error) {
			throw await this.failActivation(
				record,
				new PluginHostError(
					'ACTIVATION_FAILED',
					`激活插件 "${id}" 失败: ${messageOf(error)}`,
					id,
					{
						cause: error
					}
				)
			);
		}
		record.state = 'active';
		this.emitChange({ type: 'state', pluginId: id });
	}

	private async activateDependencies(record: PluginRecord, stack: string[]): Promise<void> {
		const id = record.info.id;
		const required = asStringRecord(record.manifest.dependencies);
		for (const [depId, range] of Object.entries(required)) {
			if (stack.includes(depId)) {
				throw new PluginHostError(
					'DEPENDENCY_CYCLE',
					`插件依赖成环: ${[...stack, depId].join(' -> ')}`,
					id
				);
			}
			const dep = this.records.get(depId);
			if (!dep) {
				throw new PluginHostError(
					'MISSING_DEPENDENCY',
					`插件 "${id}" 缺少依赖 "${depId}"`,
					id
				);
			}
			if (!satisfiesVersion(dep.info.version, range)) {
				throw new PluginHostError(
					'DEPENDENCY_VERSION',
					`插件 "${id}" 需要 "${depId}" ${range}，当前为 ${dep.info.version}`,
					id
				);
			}
			if (!dep.enabled) {
				throw new PluginHostError(
					'PLUGIN_UNAVAILABLE',
					`插件 "${id}" 的依赖 "${depId}" 已停用`,
					id
				);
			}
			await this.ensureActive(dep, [...stack, depId]);
		}
		const optional = asStringRecord(record.manifest.optionalDependencies);
		for (const [depId, range] of Object.entries(optional)) {
			const dep = this.records.get(depId);
			if (!dep || !dep.enabled || dep.state === 'incompatible') continue;
			if (stack.includes(depId)) continue;
			if (!satisfiesVersion(dep.info.version, range)) continue;
			try {
				await this.ensureActive(dep, [...stack, depId]);
			} catch (error) {
				this.log(
					'warn',
					`[yami] optional dependency "${depId}" of "${id}" failed to activate`,
					error
				);
			}
		}
	}

	private async failActivation(
		record: PluginRecord,
		error: PluginHostError
	): Promise<PluginHostError> {
		record.abort?.abort();
		record.scope?.dispose();
		record.scope = null;
		record.ctx = null;
		record.definition = null;
		record.core = null;
		record.abort = null;
		this.registry.removePlugin(record.info.id, 'runtime');
		record.messages.clear();
		if (record.enabled) this.refreshDeclarative(record);
		if (record.state !== 'incompatible') {
			record.state = 'failed';
			record.error = error.message;
		}
		this.emitChange({ type: 'state', pluginId: record.info.id });
		this.log('error', `[yami] ${error.message}`, error.cause);
		return error;
	}

	private async deactivateRecord(record: PluginRecord): Promise<void> {
		const id = record.info.id;
		record.state = 'deactivating';
		this.emitChange({ type: 'state', pluginId: id });
		record.abort?.abort();
		const definition = record.definition;
		const ctx = record.ctx;
		if (ctx) {
			try {
				await definition?.deactivate?.(ctx);
			} catch (error) {
				this.log('error', `[yami] plugin "${id}" deactivate failed`, error);
			}
		}
		record.scope?.dispose();
		record.scope = null;
		record.ctx = null;
		record.definition = null;
		record.core = null;
		record.abort = null;
		record.messages.clear();
		this.registry.removePlugin(id, 'runtime');
		this.removeDeclarative(record);
		record.state = 'inactive';
		if (record.enabled) this.refreshDeclarative(record);
		this.emitChange({ type: 'state', pluginId: id });
	}

	private async reactivateDependents(dependents: PluginRecord[]): Promise<void> {
		for (const dependent of dependents) {
			if (!dependent.enabled || dependent.state === 'incompatible') continue;
			if (dependent.state === 'active') continue;
			try {
				await this.activate(dependent.info.id);
			} catch (error) {
				this.log(
					'warn',
					`[yami] failed to reactivate dependent "${dependent.info.id}"`,
					error
				);
			}
		}
	}

	private collectActiveDependents(id: string): PluginRecord[] {
		const result: PluginRecord[] = [];
		const visit = (targetId: string): void => {
			for (const candidate of this.records.values()) {
				if (candidate.info.id === targetId || result.includes(candidate)) continue;
				const required = asStringRecord(candidate.manifest.dependencies);
				if (!(targetId in required)) continue;
				if (candidate.state !== 'active' && candidate.state !== 'activating') continue;
				visit(candidate.info.id);
				result.push(candidate);
			}
		};
		visit(id);
		return result;
	}

	private normalizeDefinition(moduleValue: unknown, pluginId: string): PluginDefinition {
		if (!moduleValue || typeof moduleValue !== 'object') {
			throw new PluginHostError(
				'INVALID_MODULE',
				`插件 "${pluginId}" 入口必须是模块对象`,
				pluginId
			);
		}
		const namespace = moduleValue as { default?: unknown };
		const candidate = 'default' in namespace ? namespace.default : moduleValue;
		if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
			throw new PluginHostError(
				'INVALID_MODULE',
				`插件 "${pluginId}" 入口必须使用 definePlugin(...) 默认导出`,
				pluginId
			);
		}
		const candidateRecord = candidate as Record<string, unknown>;
		if (
			candidateRecord.activate !== undefined &&
			typeof candidateRecord.activate !== 'function'
		) {
			throw new PluginHostError(
				'INVALID_MODULE',
				`插件 "${pluginId}" 的 activate 必须是函数`,
				pluginId
			);
		}
		if (
			candidateRecord.deactivate !== undefined &&
			typeof candidateRecord.deactivate !== 'function'
		) {
			throw new PluginHostError(
				'INVALID_MODULE',
				`插件 "${pluginId}" 的 deactivate 必须是函数`,
				pluginId
			);
		}
		return candidateRecord as PluginDefinition;
	}

	private createContext(record: PluginRecord, scope: Scope, signal: AbortSignal): PluginContext {
		const id = record.info.id;
		const guard = new HostCapabilityGuard(id, record.info.permissions);
		const core: CoreFacade = this.options.createCore
			? this.options.createCore(record.info, guard)
			: {
					info: { ...this.versions() },
					project: {
						summary: () => null
					}
				};
		record.core = core;
		const track = <T extends Disposable>(disposable: T): T => {
			scope.add(disposable);
			return disposable;
		};
		const register = <K extends ExtensionPointId>(
			point: K,
			contribution: ContributionOf<K>
		): Disposable => track(this.registry.register(point, contribution, id));
		const context: PluginContext = {
			plugin: record.info,
			signal,
			core,
			commands: {
				register: (command: CommandContribution) => register('commands', command),
				execute: (commandId, args) => this.executeCommand(commandId, args),
				has: (commandId) => this.registry.has('commands', commandId)
			},
			views: {
				register: (view: ViewContribution) => register('views', view),
				list: () => this.registry.list('views').map((entry) => entry.contribution)
			},
			inspector: {
				fields: {
					register: (field: InspectorField) => register('inspector.fields', field)
				},
				sections: {
					register: (section: InspectorSectionContribution) =>
						register('inspector.sections', section)
				}
			},
			menus: {
				contribute: (slot, item) => register('menus', { ...item, slot })
			},
			statusBar: {
				contribute: (item: StatusBarContribution) => register('statusBar', item)
			},
			settings: {
				register: (setting: SettingsContribution) => register('settings', setting),
				get: <T = Record<string, unknown>>(settingId: string) =>
					this.readSettingValues(settingId) as T
			},
			storage: {
				get: async <T = unknown>(key: string) => record.data[key] as T | undefined,
				set: async (key, value) => {
					record.data[key] = value;
					await this.persist(record);
				},
				delete: async (key) => {
					delete record.data[key];
					await this.persist(record);
				},
				keys: async () => Object.keys(record.data)
			},
			i18n: {
				t: (key, params) => this.translate(record, key, params),
				addMessages: (locale, messages) => {
					const previous = record.messages.get(locale);
					record.messages.set(locale, { ...previous, ...messages });
					return track({
						dispose: () => {
							const current = record.messages.get(locale);
							if (!current) return;
							for (const [key, value] of Object.entries(messages)) {
								if (current[key] === value) delete current[key];
							}
						}
					});
				}
			},
			ui: {
				notify: (message, level = 'info') => {
					this.notify(id, message, level);
				}
			},
			log: {
				info: (...args) => this.log('info', `[${id}] ${args.map(String).join(' ')}`),
				warn: (...args) => this.log('warn', `[${id}] ${args.map(String).join(' ')}`),
				error: (...args) =>
					this.log('error', `[${id}] ${args.map(String).join(' ')}`, args[0])
			},
			register,
			on: (event: string, listener: (payload: never) => void) =>
				track(this.addListener(id, event, listener as (payload: unknown) => void)),
			dispose: () => scope.dispose(),
			get disposed() {
				return scope.disposed;
			}
		};
		return context;
	}

	private addListener(
		pluginId: string,
		event: string,
		listener: (payload: unknown) => void | Promise<void>
	): Disposable {
		const entry: PluginListener = { pluginId, event, listener };
		this.listeners.add(entry);
		return {
			dispose: () => {
				this.listeners.delete(entry);
			}
		};
	}

	private dispatch(event: string, payload: unknown, onlyPluginId?: string): void {
		for (const entry of Array.from(this.listeners)) {
			if (entry.event !== event) continue;
			if (onlyPluginId && entry.pluginId !== onlyPluginId) continue;
			try {
				const result = entry.listener(payload);
				if (result && typeof (result as Promise<void>).then === 'function') {
					void Promise.resolve(result).catch((error: unknown) => {
						this.log(
							'error',
							`[yami] plugin "${entry.pluginId}" listener for "${event}" failed`,
							error
						);
					});
				}
			} catch (error) {
				this.log(
					'error',
					`[yami] plugin "${entry.pluginId}" listener for "${event}" failed`,
					error
				);
			}
		}
	}

	private translate(record: PluginRecord, key: string, params?: Record<string, unknown>): string {
		const locale = this.options.getLocale?.() ?? 'en-US';
		const messages = record.messages.get(locale) ?? record.messages.get(locale.split('-')[0]);
		let template: string | undefined = messages?.[key];
		if (template === undefined)
			template = this.options.resolveMessage?.(record.info.id, locale, key);
		if (template === undefined) return key;
		if (!params) return template;
		return template.replace(/\{(\w+)\}/g, (match, name: string) => {
			const value = params[name];
			return value === undefined ? match : formatValue(value);
		});
	}

	private notify(pluginId: string, message: string, level: PluginNotifyLevel): void {
		if (this.options.notify) {
			this.options.notify(pluginId, message, level);
			return;
		}
		this.log(
			level === 'error' ? 'error' : level === 'warning' ? 'warn' : 'info',
			`[${pluginId}] ${message}`
		);
	}

	private log(level: 'info' | 'warn' | 'error', message: string, error?: unknown): void {
		if (this.options.log) {
			this.options.log(level, message, error);
			return;
		}
		if (level === 'error') console.error(message, error ?? '');
		else if (level === 'warn') console.warn(message, error ?? '');
		// oxlint-disable-next-line no-console
		else console.info(message);
	}

	private buildDeclarative(record: PluginRecord): Disposable[] {
		const inserted: Disposable[] = [];
		const contributes = record.manifest.contributes;
		if (!isRecord(contributes)) return inserted;
		try {
			for (const point of EXTENSION_POINTS) {
				const entries = contributes[point];
				if (!Array.isArray(entries)) continue;
				for (const contribution of entries) {
					if (!isRecord(contribution)) continue;
					inserted.push(
						this.registry.register(point, contribution as never, record.info.id, {
							declarative: true
						})
					);
				}
			}
		} catch (error) {
			for (const disposable of inserted.reverse()) disposable.dispose();
			throw error;
		}
		return inserted;
	}

	private removeDeclarative(record: PluginRecord): void {
		const disposables = record.declarative;
		record.declarative = [];
		for (const disposable of disposables.reverse()) disposable.dispose();
	}

	private refreshDeclarative(record: PluginRecord): void {
		this.removeDeclarative(record);
		if (!record.enabled || record.state === 'incompatible') return;
		try {
			record.declarative = this.buildDeclarative(record);
		} catch (error) {
			record.diagnostics.push({
				severity: 'error',
				message: `声明式贡献注册失败: ${messageOf(error)}`
			});
			record.state = 'incompatible';
			record.error = messageOf(error);
		}
	}

	private async loadStored(pluginId: string): Promise<Record<string, unknown>> {
		try {
			const stored = await this.storage.load(pluginId);
			return isRecord(stored) ? stored : {};
		} catch (error) {
			this.log('warn', `[yami] failed to load plugin storage for "${pluginId}"`, error);
			return {};
		}
	}

	private async persist(record: PluginRecord): Promise<void> {
		try {
			await this.storage.save(record.info.id, {
				data: record.data,
				settings: record.settings
			});
		} catch (error) {
			this.log(
				'warn',
				`[yami] failed to persist plugin storage for "${record.info.id}"`,
				error
			);
		}
	}

	private requireRecord(id: string): PluginRecord {
		const record = this.records.get(id);
		if (!record) throw new PluginHostError('PLUGIN_NOT_FOUND', `未知插件: ${id}`, id);
		return record;
	}

	private snapshot(record: PluginRecord): PluginRecordSnapshot {
		const contributes: Record<string, number> = {};
		if (isRecord(record.manifest.contributes)) {
			for (const [point, entries] of Object.entries(record.manifest.contributes)) {
				if (Array.isArray(entries)) contributes[point] = entries.length;
			}
		}
		return {
			id: record.info.id,
			kind: record.info.kind,
			template: record.info.template ?? '',
			version: record.info.version,
			displayName: record.info.displayName,
			description: record.info.description ?? '',
			author: typeof record.manifest.author === 'string' ? record.manifest.author : '',
			builtin: record.builtin,
			source: record.source,
			enabled: record.enabled,
			state: record.state,
			error: record.error,
			diagnostics: record.diagnostics.map((entry) => ({ ...entry })),
			dependencies: asStringRecord(record.manifest.dependencies),
			optionalDependencies: asStringRecord(record.manifest.optionalDependencies),
			activationEvents: asStringArray(record.manifest.activationEvents),
			permissions: [...record.info.permissions],
			contributes,
			loaded: record.hasModule
		};
	}

	private emitChange(change: HostChange): void {
		for (const listener of Array.from(this.changeListeners)) {
			try {
				listener(change);
			} catch (error) {
				console.error('[yami] plugin host change listener failed:', error);
			}
		}
	}
}

export function createPluginHost(options: PluginHostOptions = {}): PluginHost {
	return new PluginHost(options);
}
