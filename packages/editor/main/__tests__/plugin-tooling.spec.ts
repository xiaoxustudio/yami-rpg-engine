import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXTENSION_POINTS } from '../../../plugin-sdk/src/index.ts';

const editorRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = path.resolve(editorRoot, '../..');
const createCli = path.join(repoRoot, 'packages/create-yami-plugin/bin/create-yami-plugin.mjs');
const pluginCli = path.join(repoRoot, 'packages/plugin-cli/bin/yami-plugin.mjs');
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

	it('scaffolds a buildable plugin project with create-yami-plugin', () => {
		const directory = path.join(repoRoot, `.tmp-scaffold-${Date.now()}`);
		pendingCleanup.push(directory);
		const created = spawnSync(
			process.execPath,
			[
				createCli,
				'--id',
				'test.scaffold',
				'--name',
				'Test Scaffold',
				'--dir',
				directory,
				'--author',
				'Yami',
				'--yes'
			],
			{ cwd: repoRoot, encoding: 'utf8' }
		);
		expect(created.status, created.stderr || created.stdout).toBe(0);
		const pkg = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
		expect(pkg.yami.plugin).toMatchObject({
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

	it('rejects forbidden host access in non-entry chunks during verify', () => {
		const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-plugin-verify-'));
		pendingCleanup.push(directory);
		const dist = path.join(directory, 'dist');
		fs.mkdirSync(dist, { recursive: true });
		fs.writeFileSync(
			path.join(dist, 'manifest.json'),
			JSON.stringify({
				manifestVersion: 1,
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
