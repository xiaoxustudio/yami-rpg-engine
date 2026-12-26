import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXTENSION_POINTS } from '../../../plugin-sdk/src/index.ts';
import { readPluginManifest } from '@open-yami/plugin-cli';

const editorRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(editorRoot, '../..');
const createCli = path.join(repoRoot, 'packages/plugin-cli/bin/ymext.mjs');
const pluginCli = path.join(repoRoot, 'packages/plugin-cli/bin/ymext.mjs');
const pendingCleanup: string[] = [];

afterEach(() => {
	while (pendingCleanup.length > 0) {
		fs.rmSync(pendingCleanup.pop()!, { recursive: true, force: true });
	}
});

describe('plugin tooling', () => {
	it('keeps extension point metadata in sync with the SDK extension points', () => {
		const metadata = JSON.parse(
			fs.readFileSync(
				path.join(repoRoot, 'packages/plugin-sdk/src/extension-points.json'),
				'utf8'
			)
		) as { points: Array<{ id: string }> };
		expect(metadata.points.map((point) => point.id)).toEqual([...EXTENSION_POINTS]);
	});

	it('scaffolds a buildable plugin project with ymext create', async () => {
		const directory = path.join(repoRoot, `.tmp-scaffold-${Date.now()}`);
		pendingCleanup.push(directory);
		const created = spawnSync(
			process.execPath,
			[
				createCli,
				'create',
				'--id',
				'test.scaffold',
				'--name',
				'Test Scaffold',
				'--dir',
				directory,
				'--author',
				'Yami',
				'--yes',
				'--no-install',
				'--no-git'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		);
		expect(created.status, created.stderr || created.stdout).toBe(0);
		const pkg = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
		expect(pkg.yami).toBeUndefined();
		expect(fs.existsSync(path.join(directory, 'ymext.config.ts'))).toBe(true);
		expect(await readPluginManifest(directory)).toMatchObject({
			id: 'test.scaffold',
			displayName: 'Test Scaffold',
			version: '0.1.0'
		});
		expect(
			fs.existsSync(path.join(directory, 'src/index.ts')) &&
				fs.existsSync(path.join(directory, 'src/HelloPanel.vue'))
		).toBe(true);
		const built = spawnSync(process.execPath, [pluginCli, 'build', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(built.status, built.stderr || built.stdout).toBe(0);
		const verified = spawnSync(process.execPath, [pluginCli, 'verify', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(verified.status, verified.stderr || verified.stdout).toBe(0);
	});

	it('loads plugin manifests from ymex.config files and prefers config over package.json', async () => {
		const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-config-'));
		pendingCleanup.push(directory);
		fs.writeFileSync(
			path.join(directory, 'package.json'),
			JSON.stringify({
				name: 'config-plugin',
				type: 'module',
				yami: { plugin: { manifestVersion: 2, id: 'pkg.id', kind: 'editor' } }
			})
		);
		const cases: Array<[string, string, string]> = [
			[
				'ymext.config.js',
				"export default { manifestVersion: 2, id: 'cfg.js', kind: 'editor' };\n",
				'cfg.js'
			],
			[
				'ymext.config.mjs',
				"export default { manifest: { manifestVersion: 2, id: 'cfg.mjs', kind: 'editor' } };\n",
				'cfg.mjs'
			],
			[
				'ymext.config.cjs',
				"module.exports = { plugin: { manifestVersion: 2, id: 'cfg.cjs', kind: 'editor' } };\n",
				'cfg.cjs'
			],
			[
				'ymext.config.ts',
				"export default () => ({ manifestVersion: 2, id: 'cfg.ts', kind: 'editor' });\n",
				'cfg.ts'
			],
			[
				'ymext.config.mts',
				"export default { manifestVersion: 2, id: 'cfg.mts', kind: 'editor' } satisfies Record<string, unknown>;\n",
				'cfg.mts'
			],
			[
				'ymext.config.cts',
				"module.exports = { yami: { plugin: { manifestVersion: 2, id: 'cfg.cts', kind: 'editor' } } };\n",
				'cfg.cts'
			],
			[
				'ymext.config.json',
				JSON.stringify({
					manifestVersion: 2,
					id: 'cfg.json',
					kind: 'editor'
				}),
				'cfg.json'
			]
		];
		await cases.reduce(async (previous, [name, source, expected]) => {
			await previous;
			const file = path.join(directory, name);
			fs.writeFileSync(file, source);
			expect((await readPluginManifest(directory)).id, name).toBe(expected);
			fs.rmSync(file);
		}, Promise.resolve());
		const jsFile = path.join(directory, 'ymext.config.js');
		const tsFile = path.join(directory, 'ymext.config.ts');
		fs.writeFileSync(
			jsFile,
			"export default { manifestVersion: 2, id: 'cfg.js', kind: 'editor' };\n"
		);
		fs.writeFileSync(
			tsFile,
			"export default { manifestVersion: 2, id: 'cfg.ts', kind: 'editor' };\n"
		);
		expect((await readPluginManifest(directory)).id).toBe('cfg.ts');
		fs.rmSync(jsFile);
		fs.rmSync(tsFile);
	});

	it('builds and verifies a plugin whose manifest is defined in ymex.config.ts', () => {
		const directory = path.join(repoRoot, `.tmp-config-plugin-${Date.now()}`);
		pendingCleanup.push(directory);
		fs.mkdirSync(path.join(directory, 'src'), { recursive: true });
		fs.writeFileSync(
			path.join(directory, 'package.json'),
			JSON.stringify({ name: 'config-plugin', type: 'module' })
		);
		fs.writeFileSync(path.join(directory, 'src/index.ts'), 'export default {};\n');
		fs.writeFileSync(
			path.join(directory, 'ymext.config.ts'),
			`export default {
	manifestVersion: 2,
	id: 'test.config',
	kind: 'editor',
	displayName: 'Config Plugin',
	version: '1.0.0',
	engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^2.0.0' },
	devEntry: './src/index.ts',
	entries: { editor: './dist/editor.js' }
};
`
		);
		const built = spawnSync(process.execPath, [pluginCli, 'build', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(built.status, built.stderr || built.stdout).toBe(0);
		const manifest = JSON.parse(
			fs.readFileSync(path.join(directory, 'dist/manifest.json'), 'utf8')
		) as { id?: string };
		expect(manifest.id).toBe('test.config');
		const verified = spawnSync(process.execPath, [pluginCli, 'verify', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(verified.status, verified.stderr || verified.stdout).toBe(0);
	});

	it('scaffolds and builds the minimal template', () => {
		const directory = path.join(repoRoot, `.tmp-minimal-${Date.now()}`);
		pendingCleanup.push(directory);
		const created = spawnSync(
			process.execPath,
			[
				createCli,
				'create',
				directory,
				'--id',
				'test.minimal',
				'--template',
				'minimal',
				'--yes',
				'--no-install',
				'--no-git'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		);
		expect(created.status, created.stderr || created.stdout).toBe(0);
		expect(fs.existsSync(path.join(directory, 'src/HelloPanel.vue'))).toBe(false);
		const pkg = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
		expect(pkg.devDependencies.vue).toBeUndefined();
		expect(pkg.devDependencies['@vitejs/plugin-vue']).toBeUndefined();
		const built = spawnSync(process.execPath, [pluginCli, 'build', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(built.status, built.stderr || built.stdout).toBe(0);
		const verified = spawnSync(process.execPath, [pluginCli, 'verify', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(verified.status, verified.stderr || verified.stdout).toBe(0);
	});

	it('prints version and rejects invalid ids', () => {
		const createVersion = spawnSync(process.execPath, [createCli, '--version'], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(createVersion.status).toBe(0);
		expect(createVersion.stdout).toContain('1.0.0');
		const cliVersion = spawnSync(process.execPath, [pluginCli, '--version'], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(cliVersion.status).toBe(0);
		expect(cliVersion.stdout).toContain('1.0.0');
		const directory = path.join(repoRoot, `.tmp-invalid-${Date.now()}`);
		pendingCleanup.push(directory);
		const invalid = spawnSync(
			process.execPath,
			[
				createCli,
				'create',
				'--id',
				'Bad ID',
				'--dir',
				directory,
				'--yes',
				'--no-install',
				'--no-git'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		);
		expect(invalid.status).toBe(1);
		expect(invalid.stderr).toContain('插件 id');
	});

	it('requires --force for a non-empty target directory', () => {
		const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-create-force-'));
		pendingCleanup.push(directory);
		fs.writeFileSync(path.join(directory, 'existing.txt'), 'x');
		const blocked = spawnSync(
			process.execPath,
			[
				createCli,
				'create',
				directory,
				'--id',
				'test.force',
				'--yes',
				'--no-install',
				'--no-git'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		);
		expect(blocked.status).toBe(1);
		expect(blocked.stderr).toContain('--force');
		expect(fs.existsSync(path.join(directory, 'existing.txt'))).toBe(true);
		const forced = spawnSync(
			process.execPath,
			[
				createCli,
				'create',
				directory,
				'--id',
				'test.force',
				'--yes',
				'--force',
				'--no-install',
				'--no-git'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		);
		expect(forced.status, forced.stderr || forced.stdout).toBe(0);
		expect(fs.existsSync(path.join(directory, 'existing.txt'))).toBe(false);
	});

	it('rejects forbidden host access in non-entry chunks during verify', () => {
		const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-verify-'));
		pendingCleanup.push(directory);
		const dist = path.join(directory, 'dist');
		fs.mkdirSync(dist, { recursive: true });
		fs.writeFileSync(
			path.join(dist, 'manifest.json'),
			JSON.stringify({
				manifestVersion: 2,
				kind: 'editor',
				id: 'test.verify',
				version: '1.0.0',
				entries: { editor: './editor.js' }
			})
		);
		fs.writeFileSync(path.join(dist, 'editor.js'), 'export default {};\n');
		fs.writeFileSync(path.join(dist, 'chunk.js'), "export const fs = import('fs');\n");
		const result = spawnSync(process.execPath, [pluginCli, 'verify', '--dir', directory], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('禁止的宿主访问');
	});

	it('generates the author guide site and extension point reference', () => {
		const out = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-docs-'));
		pendingCleanup.push(out);
		const result = spawnSync(process.execPath, [pluginCli, 'docs', '--out', out], {
			cwd: repoRoot,
			encoding: 'utf8'
		});
		expect(result.status, result.stderr || result.stdout).toBe(0);
		for (const file of [
			'index.html',
			'extension-points.html',
			'author-guide.md',
			'extension-points.md'
		]) {
			expect(fs.existsSync(path.join(out, file))).toBe(true);
		}
		const reference = fs.readFileSync(path.join(out, 'extension-points.md'), 'utf8');
		for (const point of EXTENSION_POINTS) {
			expect(reference).toContain(`\`${point}\``);
		}
	});
});
