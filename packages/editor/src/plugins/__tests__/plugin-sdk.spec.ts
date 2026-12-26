import { describe, expect, it, vi } from 'vitest';
import {
	Scope,
	definePlugin,
	parseVersion,
	readManifestFromPackage,
	satisfiesVersion,
	validateEngines,
	validateManifest,
	type PluginManifest
} from '@open-yami/plugin-sdk';

function manifest(overrides: Partial<PluginManifest> = {}): PluginManifest {
	return {
		manifestVersion: 2,
		id: 'acme.demo',
		kind: 'editor',
		version: '1.2.3',
		...overrides
	};
}

describe('plugin manifest validation', () => {
	it('accepts a minimal valid manifest', () => {
		const result = validateManifest(manifest());
		expect(result.ok).toBe(true);
		expect(result.issues).toEqual([]);
	});

	it('rejects malformed core fields and legacy manifests', () => {
		const result = validateManifest({ manifestVersion: 1, id: 'Bad Id', version: '1.0' });
		expect(result.ok).toBe(false);
		const paths = result.issues.map((issue) => issue.path);
		expect(paths).toEqual(expect.arrayContaining(['manifestVersion', 'id', 'version', 'kind']));
	});

	it('requires template linkage for runtime, command and script plugins', () => {
		const missing = validateManifest(manifest({ kind: 'runtime' }));
		expect(missing.ok).toBe(false);
		expect(missing.issues.map((issue) => issue.path)).toContain('template');
		const valid = validateManifest(manifest({ kind: 'command', template: 'template-arpg' }));
		expect(valid.ok).toBe(true);
		const editorWithTemplate = validateManifest(manifest({ kind: 'editor' }));
		expect(editorWithTemplate.ok).toBe(true);
	});

	it('requires an id or type per contribution and rejects duplicates', () => {
		const result = validateManifest(
			manifest({
				contributes: {
					commands: [{ id: 'a', title: 'A' }, { id: 'a', title: 'A again' }, {} as never],
					'inspector.fields': [{ type: 'damage-style' }, {} as never]
				}
			})
		);
		expect(result.ok).toBe(false);
		const messages = result.issues.map((issue) => issue.message);
		expect(messages.some((message) => message.includes('重复'))).toBe(true);
		expect(messages.filter((message) => message.includes('缺少必填'))).toHaveLength(2);
	});

	it('warns about unknown extension points instead of failing', () => {
		const result = validateManifest(
			manifest({
				contributes: { 'unknown.point': [{ id: 'x' }] } as never
			})
		);
		expect(result.ok).toBe(true);
		expect(result.issues[0]?.severity).toBe('warning');
	});

	it('validates permissions, activation events and settings schemas', () => {
		const result = validateManifest({
			manifestVersion: 2,
			id: 'acme.demo',
			kind: 'editor',
			version: '1.0.0',
			permissions: ['project:read', 'root:everything'],
			activationEvents: ['later'],
			dependencies: { 'acme.other': 2 },
			contributes: {
				settings: [
					{
						id: 'acme.demo',
						schema: { type: 'object', properties: { bad: { type: 'object' } } }
					}
				]
			}
		});
		expect(result.ok).toBe(false);
		const paths = result.issues.map((issue) => issue.path);
		expect(paths).toEqual(
			expect.arrayContaining([
				'permissions',
				'activationEvents',
				'dependencies.acme.other',
				'contributes.settings[0].schema.properties.bad.type'
			])
		);
	});

	it('validates custom settings fields against inspector field types', () => {
		const valid = validateManifest(
			manifest({
				contributes: {
					settings: [
						{
							id: 'acme.settings',
							schema: {
								type: 'object',
								properties: { tone: { type: 'custom', fieldType: 'demo-tone' } }
							}
						}
					]
				}
			})
		);
		expect(valid.ok).toBe(true);
		const missing = validateManifest(
			manifest({
				contributes: {
					settings: [
						{
							id: 'acme.settings',
							schema: {
								type: 'object',
								properties: { tone: { type: 'custom' } }
							}
						}
					]
				}
			})
		);
		expect(missing.ok).toBe(false);
		expect(missing.issues.some((entry) => entry.path.includes('fieldType'))).toBe(true);
	});

	it('validates runtime command groups and nested commands', () => {
		const valid = validateManifest(
			manifest({
				contributes: {
					'runtime.commandGroups': [
						{ id: 'group-a', commands: [{ id: 'command-a' }, { id: 'command-b' }] }
					]
				}
			})
		);
		expect(valid.ok).toBe(true);
		const invalid = validateManifest(
			manifest({
				contributes: {
					'runtime.commandGroups': [
						{ id: 'group-a', commands: [{ id: 'same' }, { id: 'same' }] },
						{ id: 'group-b', commands: 'nope' }
					] as never
				}
			})
		);
		expect(invalid.ok).toBe(false);
		expect(invalid.issues.some((entry) => entry.path.includes('commands'))).toBe(true);
	});

	it('reads a manifest from package.json yami.plugin', () => {
		const value = manifest();
		expect(readManifestFromPackage({ yami: { plugin: value } })).toBe(value);
		expect(readManifestFromPackage({ yami: { plugin: null } })).toBeUndefined();
		expect(readManifestFromPackage('nope')).toBeUndefined();
	});
});

describe('semver version ranges', () => {
	it('parses prerequisites and compares versions', () => {
		expect(parseVersion('1.2.3-beta.1')).toEqual({
			major: 1,
			minor: 2,
			patch: 3,
			prerelease: 'beta.1'
		});
		expect(parseVersion('nope')).toBeNull();
	});

	it('satisfies caret, tilde and comparator ranges', () => {
		expect(satisfiesVersion('1.2.3', '^1.0.0')).toBe(true);
		expect(satisfiesVersion('2.0.0', '^1.0.0')).toBe(false);
		expect(satisfiesVersion('0.2.9', '^0.2.3')).toBe(true);
		expect(satisfiesVersion('0.3.0', '^0.2.3')).toBe(false);
		expect(satisfiesVersion('1.2.9', '~1.2.3')).toBe(true);
		expect(satisfiesVersion('1.3.0', '~1.2.3')).toBe(false);
		expect(satisfiesVersion('1.5.0', '>=1.0.0 <2.0.0')).toBe(true);
		expect(satisfiesVersion('2.0.0', '>=1.0.0 <2.0.0')).toBe(false);
		expect(satisfiesVersion('3.1.0', '^1.0.0 || ^3.0.0')).toBe(true);
		expect(satisfiesVersion('1.2.3', '*')).toBe(true);
		expect(satisfiesVersion('1.2.3', '1.2.3')).toBe(true);
		expect(satisfiesVersion('1.2.4', '1.2.3')).toBe(false);
		expect(satisfiesVersion('1.2.4', '1.2')).toBe(true);
		expect(satisfiesVersion('1.2.3', '^1.2.3-beta.1')).toBe(true);
	});

	it('reports engine mismatches with paths', () => {
		const issues = validateEngines(
			manifest({ engines: { editor: '^2.0.0', core: '^1.0.0' } }),
			{
				editor: '1.5.0',
				core: '1.0.0',
				pluginApi: '2.0.0'
			}
		);
		expect(issues).toHaveLength(1);
		expect(issues[0]?.path).toBe('engines.editor');
	});
});

describe('scope and definePlugin', () => {
	it('disposes disposables in reverse order and only once', () => {
		const order: string[] = [];
		const scope = new Scope();
		scope.add(() => order.push('first'));
		scope.add({ dispose: () => order.push('second') });
		scope.dispose();
		scope.dispose();
		expect(order).toEqual(['second', 'first']);
		expect(scope.disposed).toBe(true);
	});

	it('runs immediately when added to a disposed scope and isolates failures', () => {
		const scope = new Scope();
		scope.dispose();
		const callback = vi.fn();
		scope.add(callback);
		expect(callback).toHaveBeenCalledTimes(1);

		const failing = new Scope();
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const survived = vi.fn();
		failing.add(() => {
			throw new Error('boom');
		});
		failing.add(survived);
		failing.dispose();
		expect(survived).toHaveBeenCalledTimes(1);
		errorSpy.mockRestore();
	});

	it('definePlugin returns the definition unchanged', () => {
		const definition = definePlugin({ activate: () => undefined });
		expect(definition.activate).toBeTypeOf('function');
	});
});
