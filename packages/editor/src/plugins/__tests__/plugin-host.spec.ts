import { describe, expect, it, vi } from 'vitest';
import {
	CapabilityError,
	definePlugin,
	type PluginContext,
	type PluginDefinition,
	type PluginManifest,
	type SettingsContribution
} from '@open-yami/plugin-sdk';
import {
	MemoryStorageBackend,
	PluginHost,
	PluginHostError,
	type PluginHostOptions,
	type PluginSource
} from '@open-yami/plugin-host';

function manifest(id: string, overrides: Partial<PluginManifest> = {}): PluginManifest {
	return {
		manifestVersion: 2,
		kind: 'editor',
		id,
		version: '1.0.0',
		engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
		...overrides
	};
}

function source(
	manifestValue: PluginManifest,
	definition: PluginDefinition,
	options: Partial<PluginSource> = {}
): PluginSource {
	return {
		manifest: manifestValue,
		load: () => ({ default: definition }),
		...options
	};
}

function createHost(options: Partial<PluginHostOptions> = {}): PluginHost {
	return new PluginHost({ editorVersion: '1.0.0', coreVersion: '1.0.0', ...options });
}

async function expectHostError(promise: Promise<unknown>, code: string): Promise<PluginHostError> {
	try {
		await promise;
	} catch (error) {
		expect(error).toBeInstanceOf(PluginHostError);
		expect((error as PluginHostError).code).toBe(code);
		return error as PluginHostError;
	}
	throw new Error(`expected PluginHostError "${code}"`);
}

const settingsContribution: SettingsContribution = {
	id: 'acme.settings',
	title: 'Acme Settings',
	schema: {
		type: 'object',
		properties: {
			name: { type: 'string', title: 'Name', default: 'anon' },
			count: { type: 'number', title: 'Count', default: 2, minimum: 1, maximum: 5 },
			enabled: { type: 'boolean', title: 'Enabled', default: false },
			mode: {
				type: 'select',
				title: 'Mode',
				default: 'a',
				options: [
					{ label: 'A', value: 'a' },
					{ label: 'B', value: 'b' }
				]
			}
		}
	}
};

describe('PluginHost registration and validation', () => {
	it('registers declarative contributions without activating the plugin', async () => {
		const host = createHost();
		const snapshot = await host.addSource(
			source(
				manifest('acme.declarative', {
					contributes: {
						commands: [{ id: 'acme.hello', title: 'Hello', category: 'Demo' }],
						views: [{ id: 'acme.view', title: 'Acme View', location: 'panel' }]
					}
				}),
				definePlugin({})
			)
		);
		expect(snapshot.state).toBe('inactive');
		expect(snapshot.contributes).toEqual({ commands: 1, views: 1 });
		expect(host.registry.get('commands', 'acme.hello')?.declarative).toBe(true);
		expect(host.registry.get('commands', 'acme.hello')?.contribution.title).toBe('Hello');
		expect(host.registry.get('views', 'acme.view')?.contribution.location).toBe('panel');
	});

	it('lists invalid manifests as incompatible and refuses to activate them', async () => {
		const host = createHost();
		const snapshot = await host.addSource({
			manifest: { manifestVersion: 1, id: 'acme.broken', version: 'not-semver' },
			load: () => ({})
		});
		expect(snapshot.state).toBe('incompatible');
		expect(snapshot.diagnostics.some((entry) => entry.severity === 'error')).toBe(true);
		await expectHostError(host.activate('acme.broken'), 'PLUGIN_UNAVAILABLE');
	});

	it('checks engines, duplicate ids and duplicate contributions', async () => {
		const host = createHost();
		const incompatible = await host.addSource(
			source(manifest('acme.future', { engines: { editor: '^2.0.0' } }), definePlugin({}))
		);
		expect(incompatible.state).toBe('incompatible');
		expect(incompatible.error).toContain('engines.editor');

		await host.addSource(source(manifest('acme.first'), definePlugin({})));
		await expectHostError(
			host.addSource(source(manifest('acme.first'), definePlugin({}))),
			'DUPLICATE_PLUGIN'
		);

		await host.addSource(
			source(
				manifest('acme.owner', {
					contributes: { commands: [{ id: 'shared.command', title: 'Shared' }] }
				}),
				definePlugin({})
			)
		);
		const second = await host.addSource(
			source(
				manifest('acme.conflict', {
					contributes: {
						commands: [{ id: 'shared.command', title: 'Conflict' }],
						views: [{ id: 'acme.conflict.view', title: 'Should roll back' }]
					}
				}),
				definePlugin({})
			)
		);
		expect(second.state).toBe('incompatible');
		expect(second.error).toContain('shared.command');
		expect(host.registry.get('views', 'acme.conflict.view')).toBeUndefined();
		expect(host.registry.get('commands', 'shared.command')?.pluginId).toBe('acme.owner');
	});
});

describe('PluginHost lifecycle', () => {
	it('activates lazily when a declarative command is executed and merges metadata', async () => {
		const host = createHost();
		const activated = vi.fn();
		await host.addSource(
			source(
				manifest('acme.hello', {
					contributes: {
						commands: [{ id: 'acme.hello', title: 'Hello', category: 'Demo' }]
					}
				}),
				definePlugin({
					activate(ctx) {
						activated();
						ctx.commands.register({
							id: 'acme.hello',
							run: (args) => `hello ${String(args)}`
						});
					}
				})
			)
		);
		expect(activated).not.toHaveBeenCalled();
		const result = await host.executeCommand('acme.hello', 'world');
		expect(result).toBe('hello world');
		expect(activated).toHaveBeenCalledTimes(1);
		expect(host.get('acme.hello')?.state).toBe('active');
		const record = host.registry.get('commands', 'acme.hello');
		expect(record?.declarative).toBe(false);
		expect(record?.contribution.title).toBe('Hello');
		expect(record?.contribution.category).toBe('Demo');
		expect(typeof record?.contribution.run).toBe('function');
	});

	it('disposes runtime contributions, listeners and context on deactivate and restores declarative ones', async () => {
		const host = createHost();
		const listener = vi.fn();
		const disposed = vi.fn();
		await host.addSource(
			source(
				manifest('acme.runtime', {
					contributes: { commands: [{ id: 'acme.runtime', title: 'Runtime' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.runtime', run: () => 'ok' });
						ctx.views.register({ id: 'acme.runtime.panel', title: 'Panel' });
						ctx.inspector.fields.register({
							type: 'acme-field',
							component: () => null
						});
						ctx.inspector.sections.register({
							id: 'acme-section',
							component: () => null
						});
						ctx.menus.contribute('menu/tools', {
							id: 'acme-menu',
							command: 'acme.runtime',
							title: 'Menu'
						});
						ctx.statusBar.contribute({ id: 'acme-status', text: 'Ready' });
						ctx.on('ping', listener);
						ctx.signal.addEventListener('abort', () => disposed());
					}
				})
			)
		);
		await host.activate('acme.runtime');
		expect(host.registry.list('commands')).toHaveLength(1);
		expect(host.registry.get('views', 'acme.runtime.panel')).toBeDefined();
		expect(host.registry.get('inspector.fields', 'acme-field')).toBeDefined();
		expect(host.registry.get('inspector.sections', 'acme-section')).toBeDefined();
		expect(host.registry.get('menus', 'acme-menu')).toBeDefined();
		expect(host.registry.get('statusBar', 'acme-status')).toBeDefined();
		host.emit('ping', { n: 1 });
		expect(listener).toHaveBeenCalledTimes(1);

		await host.deactivate('acme.runtime');
		expect(disposed).toHaveBeenCalledTimes(1);
		expect(host.get('acme.runtime')?.state).toBe('inactive');
		expect(host.registry.get('commands', 'acme.runtime')?.declarative).toBe(true);
		expect(host.registry.get('commands', 'acme.runtime')?.contribution.run).toBeUndefined();
		expect(host.registry.get('views', 'acme.runtime.panel')).toBeUndefined();
		expect(host.registry.get('inspector.fields', 'acme-field')).toBeUndefined();
		expect(host.registry.get('inspector.sections', 'acme-section')).toBeUndefined();
		expect(host.registry.get('menus', 'acme-menu')).toBeUndefined();
		expect(host.registry.get('statusBar', 'acme-status')).toBeUndefined();
		host.emit('ping', { n: 2 });
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('disable removes declarative contributions and enable restores them', async () => {
		const host = createHost();
		await host.addSource(
			source(
				manifest('acme.toggle', {
					contributes: {
						commands: [{ id: 'acme.toggle', title: 'Toggle' }],
						settings: [settingsContribution]
					}
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.toggle', run: () => 'ran' });
					}
				})
			)
		);
		await host.activate('acme.toggle');
		expect(host.registry.get('commands', 'acme.toggle')?.declarative).toBe(false);

		await host.setEnabled('acme.toggle', false);
		expect(host.get('acme.toggle')?.enabled).toBe(false);
		expect(host.get('acme.toggle')?.state).toBe('inactive');
		expect(host.registry.list('commands')).toHaveLength(0);
		expect(host.registry.list('settings')).toHaveLength(0);
		await expectHostError(host.activate('acme.toggle'), 'PLUGIN_UNAVAILABLE');
		await expectHostError(host.executeCommand('acme.toggle'), 'UNKNOWN_COMMAND');

		await host.setEnabled('acme.toggle', true);
		expect(host.registry.get('commands', 'acme.toggle')?.declarative).toBe(true);
		expect(host.registry.list('settings')).toHaveLength(1);
		expect(await host.executeCommand('acme.toggle')).toBe('ran');
	});

	it('rolls back registrations and restores declarative contributions when activation throws', async () => {
		const host = createHost();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		await host.addSource(
			source(
				manifest('acme.failing', {
					contributes: { commands: [{ id: 'acme.failing', title: 'Failing' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.ephemeral', run: () => 'never' });
						ctx.views.register({ id: 'acme.failing.panel', title: 'Gone' });
						throw new Error('boom');
					}
				})
			)
		);
		await expectHostError(host.activate('acme.failing'), 'ACTIVATION_FAILED');
		errorSpy.mockRestore();
		const snapshot = host.get('acme.failing');
		expect(snapshot?.state).toBe('failed');
		expect(snapshot?.error).toContain('boom');
		expect(host.registry.get('commands', 'acme.ephemeral')).toBeUndefined();
		expect(host.registry.get('views', 'acme.failing.panel')).toBeUndefined();
		expect(host.registry.get('commands', 'acme.failing')?.declarative).toBe(true);
		expect(host.registry.get('commands', 'acme.failing')?.contribution.run).toBeUndefined();
	});

	it('retries a failed activation through reload', async () => {
		const host = createHost();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		let attempts = 0;
		await host.addSource(
			source(
				manifest('acme.retry', {
					contributes: { commands: [{ id: 'acme.retry', title: 'Retry' }] }
				}),
				definePlugin({
					activate(ctx) {
						attempts++;
						if (attempts === 1) throw new Error('first attempt');
						ctx.commands.register({ id: 'acme.retry', run: () => 'fixed' });
					}
				})
			)
		);
		await expectHostError(host.activate('acme.retry'), 'ACTIVATION_FAILED');
		await host.reload('acme.retry');
		expect(host.get('acme.retry')?.state).toBe('active');
		expect(await host.executeCommand('acme.retry')).toBe('fixed');
		errorSpy.mockRestore();
	});

	it('reports unknown and unimplemented commands', async () => {
		const host = createHost();
		await expectHostError(host.executeCommand('nope'), 'UNKNOWN_COMMAND');
		await host.addSource(
			source(
				manifest('acme.empty', {
					contributes: { commands: [{ id: 'acme.empty', title: 'Empty' }] }
				}),
				definePlugin({})
			)
		);
		await expectHostError(host.executeCommand('acme.empty'), 'COMMAND_NOT_IMPLEMENTED');
	});
});

describe('PluginHost dependencies', () => {
	it('activates required dependencies first, cascades deactivation and keeps dependents active on reload', async () => {
		const host = createHost();
		const deactivationOrder: string[] = [];
		let baseActivations = 0;
		await host.addSource(
			source(
				manifest('acme.base', {
					contributes: { commands: [{ id: 'acme.base', title: 'Base' }] }
				}),
				definePlugin({
					activate(ctx) {
						baseActivations++;
						ctx.commands.register({
							id: 'acme.base',
							run: () => `base-${baseActivations}`
						});
					},
					deactivate() {
						deactivationOrder.push('base');
					}
				})
			)
		);
		await host.addSource(
			source(
				manifest('acme.child', {
					dependencies: { 'acme.base': '^1.0.0' },
					contributes: { commands: [{ id: 'acme.child', title: 'Child' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.child',
							run: () => ctx.core.info.editor
						});
					},
					deactivate() {
						deactivationOrder.push('child');
					}
				})
			)
		);
		await host.activate('acme.child');
		expect(host.get('acme.base')?.state).toBe('active');
		expect(host.get('acme.child')?.state).toBe('active');

		await host.deactivate('acme.base');
		expect(deactivationOrder).toEqual(['child', 'base']);
		expect(host.get('acme.child')?.state).toBe('inactive');
		expect(host.get('acme.base')?.state).toBe('inactive');

		await host.activate('acme.child');
		const baseBefore = await host.executeCommand('acme.base');
		await host.hotReload('acme.base', {
			default: definePlugin({
				activate(ctx) {
					ctx.commands.register({ id: 'acme.base', run: () => 'base-v2' });
				}
			})
		});
		expect(host.get('acme.base')?.state).toBe('active');
		expect(host.get('acme.child')?.state).toBe('active');
		expect(baseBefore).toBe('base-2');
		expect(await host.executeCommand('acme.base')).toBe('base-v2');
	});

	it('fails activation on missing, mismatched or disabled dependencies', async () => {
		const host = createHost();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const makeDependent = (id: string, dependencies: Record<string, string>) =>
			host.addSource(
				source(manifest(id, { dependencies }), definePlugin({ activate: () => undefined }))
			);

		await makeDependent('acme.missing', { 'acme.none': '^1.0.0' });
		const missing = await expectHostError(host.activate('acme.missing'), 'MISSING_DEPENDENCY');
		expect(missing.pluginId).toBe('acme.missing');
		expect(host.get('acme.missing')?.state).toBe('failed');

		await host.addSource(source(manifest('acme.dep', { version: '1.2.0' }), definePlugin({})));
		await makeDependent('acme.mismatch', { 'acme.dep': '^2.0.0' });
		await expectHostError(host.activate('acme.mismatch'), 'DEPENDENCY_VERSION');

		await host.setEnabled('acme.dep', false);
		await makeDependent('acme.disabled', { 'acme.dep': '^1.0.0' });
		await expectHostError(host.activate('acme.disabled'), 'PLUGIN_UNAVAILABLE');
		errorSpy.mockRestore();
	});

	it('rejects dependency cycles', async () => {
		const host = createHost();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		await host.addSource(
			source(
				manifest('acme.cycle.a', { dependencies: { 'acme.cycle.b': '^1.0.0' } }),
				definePlugin({})
			)
		);
		await host.addSource(
			source(
				manifest('acme.cycle.b', { dependencies: { 'acme.cycle.a': '^1.0.0' } }),
				definePlugin({})
			)
		);
		const error = await expectHostError(host.activate('acme.cycle.a'), 'DEPENDENCY_CYCLE');
		expect(error.message).toContain('acme.cycle.a');
		expect(host.get('acme.cycle.a')?.state).toBe('failed');
		expect(host.get('acme.cycle.b')?.state).toBe('failed');
		errorSpy.mockRestore();
	});

	it('ignores unavailable optional dependencies', async () => {
		const host = createHost();
		await host.addSource(
			source(
				manifest('acme.optional', { optionalDependencies: { 'acme.none': '^1.0.0' } }),
				definePlugin({})
			)
		);
		await host.activate('acme.optional');
		expect(host.get('acme.optional')?.state).toBe('active');
	});

	it('blocks uninstall while required dependents exist unless forced', async () => {
		const storage = new MemoryStorageBackend();
		const scopedHost = createHost({ storage });
		await scopedHost.addSource(source(manifest('acme.base'), definePlugin({})));
		await scopedHost.addSource(
			source(
				manifest('acme.child', { dependencies: { 'acme.base': '^1.0.0' } }),
				definePlugin({})
			)
		);
		await scopedHost.activate('acme.child');
		await expectHostError(scopedHost.uninstall('acme.base'), 'HAS_DEPENDENTS');
		await scopedHost.uninstall('acme.base', { force: true });
		expect(scopedHost.list()).toHaveLength(0);
	});
});

describe('PluginHost HMR', () => {
	it('hot reloads an active plugin, swaps its contributions and reactivates dependents', async () => {
		const host = createHost();
		const oldCleanup = vi.fn();
		await host.addSource(
			source(
				manifest('acme.hot', {
					contributes: { commands: [{ id: 'acme.hot', title: 'Hot' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.hot', run: () => 'v1' });
						ctx.views.register({ id: 'acme.hot.panel', title: 'V1' });
						ctx.on('ping', oldCleanup);
					}
				})
			)
		);
		await host.addSource(
			source(
				manifest('acme.hot.child', { dependencies: { 'acme.hot': '^1.0.0' } }),
				definePlugin({})
			)
		);
		await host.activate('acme.hot.child');
		expect(await host.executeCommand('acme.hot')).toBe('v1');
		host.emit('ping', undefined);
		expect(oldCleanup).toHaveBeenCalledTimes(1);

		const nextModule = {
			default: definePlugin({
				activate(ctx: PluginContext) {
					ctx.commands.register({ id: 'acme.hot', run: () => 'v2' });
					ctx.views.register({ id: 'acme.hot.panel', title: 'V2' });
				}
			})
		};
		await host.hotReload('acme.hot', nextModule);
		expect(host.get('acme.hot')?.state).toBe('active');
		expect(host.get('acme.hot.child')?.state).toBe('active');
		expect(await host.executeCommand('acme.hot')).toBe('v2');
		expect(host.registry.get('views', 'acme.hot.panel')?.contribution.title).toBe('V2');
		host.emit('ping', undefined);
		expect(oldCleanup).toHaveBeenCalledTimes(1);
	});

	it('marks the plugin failed if the hot-reloaded module cannot activate', async () => {
		const host = createHost();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		await host.addSource(
			source(
				manifest('acme.hot.fail', {
					contributes: { commands: [{ id: 'acme.hot.fail', title: 'Hot Fail' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.hot.fail', run: () => 'v1' });
					}
				})
			)
		);
		await host.activate('acme.hot.fail');
		const broken = {
			default: definePlugin({
				activate() {
					throw new Error('new code is broken');
				}
			})
		};
		await expectHostError(host.hotReload('acme.hot.fail', broken), 'ACTIVATION_FAILED');
		expect(host.get('acme.hot.fail')?.state).toBe('failed');
		expect(host.registry.get('commands', 'acme.hot.fail')?.declarative).toBe(true);
		expect(host.registry.get('commands', 'acme.hot.fail')?.contribution.run).toBeUndefined();
		expect(host.get('acme.hot.fail')?.error).toContain('new code is broken');
		errorSpy.mockRestore();
	});

	it('only swaps the module for an inactive plugin and leaves it lazy', async () => {
		const host = createHost();
		await host.addSource(
			source(
				manifest('acme.hot.idle', {
					contributes: { commands: [{ id: 'acme.hot.idle', title: 'Idle' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.hot.idle', run: () => 'old' });
					}
				})
			)
		);
		await host.hotReload('acme.hot.idle', {
			default: definePlugin({
				activate(ctx) {
					ctx.commands.register({ id: 'acme.hot.idle', run: () => 'new' });
				}
			})
		});
		expect(host.get('acme.hot.idle')?.state).toBe('inactive');
		expect(await host.executeCommand('acme.hot.idle')).toBe('new');
	});
});

describe('PluginHost capabilities, settings, storage and i18n', () => {
	function capabilityHost(): PluginHost {
		return createHost({
			createCore: (info, guard) => ({
				info: { editor: '1.0.0', core: '1.0.0', pluginApi: '2.0.0' },
				project: {
					summary: () => {
						guard.require('project:read', 'project.summary()');
						return { open: true, name: info.id, path: '/projects/demo' };
					}
				}
			})
		});
	}

	it('enforces declared permissions through the capability guard', async () => {
		const host = capabilityHost();
		await host.addSource(
			source(
				manifest('acme.allowed', {
					permissions: ['project:read'],
					contributes: { commands: [{ id: 'acme.allowed' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.allowed',
							run: () => ctx.core.project.summary()
						});
					}
				})
			)
		);
		await host.addSource(
			source(
				manifest('acme.denied', { contributes: { commands: [{ id: 'acme.denied' }] } }),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.denied',
							run: () => {
								try {
									ctx.core.project.summary();
									return 'allowed';
								} catch (error) {
									return error instanceof CapabilityError
										? `denied:${error.permission}`
										: 'unknown';
								}
							}
						});
					}
				})
			)
		);
		expect(await host.executeCommand('acme.allowed')).toEqual({
			open: true,
			name: 'acme.allowed',
			path: '/projects/demo'
		});
		expect(await host.executeCommand('acme.denied')).toBe('denied:project:read');
	});

	it('merges setting defaults, validates values, persists them and notifies the owner', async () => {
		const backend = new MemoryStorageBackend();
		const host = createHost({ storage: backend });
		const changes: unknown[] = [];
		await host.addSource(
			source(
				manifest('acme.settings', {
					contributes: { settings: [settingsContribution] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.on('settings:changed', (payload) => changes.push(payload));
					}
				})
			)
		);
		await host.activate('acme.settings');
		expect(host.getSettingValues('acme.settings', 'acme.settings')).toEqual({
			name: 'anon',
			count: 2,
			enabled: false,
			mode: 'a'
		});
		await host.setSettingValue('acme.settings', 'acme.settings', 'name', 'Ada');
		await host.setSettingValue('acme.settings', 'acme.settings', 'count', 4);
		await host.setSettingValue('acme.settings', 'acme.settings', 'enabled', true);
		await host.setSettingValue('acme.settings', 'acme.settings', 'mode', 'b');
		expect(host.getSettingValues('acme.settings', 'acme.settings')).toEqual({
			name: 'Ada',
			count: 4,
			enabled: true,
			mode: 'b'
		});
		expect(changes).toHaveLength(4);
		await expectHostError(
			host.setSettingValue('acme.settings', 'acme.settings', 'count', 99),
			'INVALID_SETTING'
		);
		await expectHostError(
			host.setSettingValue('acme.settings', 'acme.settings', 'mode', 'z'),
			'INVALID_SETTING'
		);
		await expectHostError(
			host.setSettingValue('acme.settings', 'acme.settings', 'missing', 1),
			'INVALID_SETTING'
		);
		await expectHostError(
			host.setSettingValue('acme.nobody', 'acme.settings', 'name', 'x'),
			'SETTING_NOT_FOUND'
		);

		await host.deactivate('acme.settings');
		await host.activate('acme.settings');
		await host.setSettingValue('acme.settings', 'acme.settings', 'name', 'Grace');
		expect(changes).toHaveLength(5);

		const restarted = createHost({ storage: backend });
		await restarted.addSource(
			source(
				manifest('acme.settings', {
					contributes: { settings: [settingsContribution] }
				}),
				definePlugin({})
			)
		);
		await restarted.addSource(
			source(
				manifest('acme.settings.reader', {
					contributes: { commands: [{ id: 'acme.settings.read' }] }
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.settings.read',
							run: () => ctx.settings.get('acme.settings')
						});
					}
				})
			)
		);
		expect(await restarted.executeCommand('acme.settings.read')).toEqual({
			name: 'Grace',
			count: 4,
			enabled: true,
			mode: 'b'
		});
	});

	it('persists arbitrary storage values across hosts and removes them on uninstall', async () => {
		const backend = new MemoryStorageBackend();
		const host = createHost({ storage: backend });
		await host.addSource(
			source(
				manifest('acme.store', { contributes: { commands: [{ id: 'acme.store.write' }] } }),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.store.write',
							run: async () => {
								await ctx.storage.set('count', 3);
								await ctx.storage.set('label', 'third');
								return ctx.storage.keys();
							}
						});
					}
				})
			)
		);
		expect(await host.executeCommand('acme.store.write')).toEqual(['count', 'label']);
		await host.uninstall('acme.store');
		expect(backend.load('acme.store')).toBeUndefined();
	});

	it('exposes settings values through ctx.settings.get', async () => {
		const backend = new MemoryStorageBackend();
		const host = createHost({ storage: backend });
		await host.addSource(
			source(
				manifest('acme.settings.get', {
					contributes: {
						commands: [{ id: 'acme.settings.get' }],
						settings: [settingsContribution]
					}
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.settings.get',
							run: () => {
								const values = ctx.settings.get<{ name: string }>('acme.settings');
								return values.name;
							}
						});
					}
				})
			)
		);
		await host.setSettingValue('acme.settings.get', 'acme.settings', 'name', 'Linus');
		expect(await host.executeCommand('acme.settings.get')).toBe('Linus');
	});

	it('translates plugin messages with interpolation and falls back to keys', async () => {
		const host = createHost({ getLocale: () => 'zh-CN' });
		await host.addSource(
			source(
				manifest('acme.i18n', { contributes: { commands: [{ id: 'acme.i18n' }] } }),
				definePlugin({
					activate(ctx) {
						ctx.i18n.addMessages('zh-CN', { hello: '你好 {name}', plain: '简单' });
						ctx.commands.register({
							id: 'acme.i18n',
							run: () => [
								ctx.i18n.t('hello', { name: 'Yami' }),
								ctx.i18n.t('plain'),
								ctx.i18n.t('missing')
							]
						});
					}
				})
			)
		);
		expect(await host.executeCommand('acme.i18n')).toEqual(['你好 Yami', '简单', 'missing']);
	});
});

describe('PluginHost activation events and subscriptions', () => {
	it('activates only plugins matching an activation event unless disabled', async () => {
		const host = createHost();
		await host.addSource(
			source(
				manifest('acme.onview', { activationEvents: ['onView:acme.view'] }),
				definePlugin({})
			)
		);
		await host.addSource(
			source(
				manifest('acme.onstartup', { activationEvents: ['onStartup'] }),
				definePlugin({})
			)
		);
		await host.addSource(
			source(
				manifest('acme.off', { activationEvents: ['onView:acme.view'] }),
				definePlugin({})
			)
		);
		await host.setEnabled('acme.off', false);
		await host.fireActivationEvent('onView:acme.view');
		expect(host.get('acme.onview')?.state).toBe('active');
		expect(host.get('acme.onstartup')?.state).toBe('inactive');
		expect(host.get('acme.off')?.state).toBe('inactive');
		await host.fireActivationEvent('onStartup');
		expect(host.get('acme.onstartup')?.state).toBe('active');
	});

	it('publishes change events for registration, states, settings and hot reload', async () => {
		const host = createHost();
		const changes: string[] = [];
		host.subscribe((change) => changes.push(`${change.type}:${change.pluginId ?? ''}`));
		await host.addSource(
			source(
				manifest('acme.events', {
					contributes: {
						commands: [{ id: 'acme.events' }],
						settings: [settingsContribution]
					}
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({ id: 'acme.events', run: () => 'ok' });
					}
				})
			)
		);
		await host.activate('acme.events');
		await host.setSettingValue('acme.events', 'acme.settings', 'name', 'Zoe');
		await host.hotReload('acme.events', {
			default: definePlugin({
				activate(ctx) {
					ctx.commands.register({ id: 'acme.events', run: () => 'v2' });
				}
			})
		});
		await host.setEnabled('acme.events', false);
		expect(changes).toEqual(
			expect.arrayContaining([
				'registered:acme.events',
				'state:acme.events',
				'settings:acme.events',
				'reload:acme.events',
				'enabled:acme.events'
			])
		);
		await host.dispose();
		expect(host.registry.list('commands')).toHaveLength(0);
	});
});

describe('PluginHost.updateManifest', () => {
	it('replaces declarative contributions and restarts an active plugin from the new manifest', async () => {
		const host = createHost();
		await host.addSource(
			source(
				manifest('acme.manifest', {
					contributes: {
						commands: [{ id: 'acme.manifest', title: 'Old' }],
						views: [{ id: 'acme.manifest.view', title: 'Old View' }]
					}
				}),
				definePlugin({
					activate(ctx) {
						ctx.commands.register({
							id: 'acme.manifest',
							title: 'Old',
							run: () => 'old'
						});
					}
				})
			)
		);
		await host.activate('acme.manifest');
		await host.updateManifest(
			'acme.manifest',
			manifest('acme.manifest', {
				version: '2.0.0',
				displayName: 'New Name',
				contributes: {
					commands: [{ id: 'acme.manifest', title: 'New' }],
					views: [{ id: 'acme.manifest.view', title: 'New View', location: 'panel' }]
				}
			}),
			{
				load: () => ({
					default: definePlugin({
						activate(ctx) {
							ctx.commands.register({
								id: 'acme.manifest',
								title: 'New',
								run: () => 'new'
							});
						}
					})
				})
			}
		);
		expect(host.get('acme.manifest')).toMatchObject({
			version: '2.0.0',
			displayName: 'New Name',
			state: 'active'
		});
		expect(host.registry.get('views', 'acme.manifest.view')?.contribution.title).toBe(
			'New View'
		);
		expect(await host.executeCommand('acme.manifest')).toBe('new');
		await expectHostError(
			host.updateManifest('acme.manifest', manifest('acme.other')),
			'INVALID_MANIFEST'
		);
		await host.dispose();
	});
});
