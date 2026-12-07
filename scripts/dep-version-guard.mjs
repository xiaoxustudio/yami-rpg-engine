#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AS_JSON = process.argv.includes('--json');

function readJson(relativePath) {
	return JSON.parse(readFileSync(join(ROOT, relativePath), 'utf8'));
}

function readCatalogElectron() {
	const lines = readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8').split(/\r?\n/);
	let inCatalog = false;
	for (const line of lines) {
		if (/^catalog:\s*$/.test(line)) {
			inCatalog = true;
			continue;
		}
		if (!inCatalog) continue;
		if (line.trim() !== '' && /^\S/.test(line)) break;
		const match = /^\s+electron:\s*['"]?([^'"\s]+)['"]?\s*$/.exec(line);
		if (match) return match[1];
	}
	return undefined;
}

export function findDrift(entries) {
	const byValue = new Map();
	for (const { name, value } of entries) {
		if (!value) continue;
		if (!byValue.has(value)) byValue.set(value, []);
		byValue.get(value).push(name);
	}
	return byValue;
}

const SOURCES = [
	{ name: 'catalog.electron', hint: 'pnpm-workspace.yaml', read: readCatalogElectron },
	{
		name: 'editor.build.electronVersion',
		hint: 'packages/editor/package.json',
		read: () => readJson('packages/editor/package.json').build?.electronVersion
	},
	{
		name: 'export-electron.yami.electronVersion',
		hint: 'packages/export-electron/package.json',
		read: () => readJson('packages/export-electron/package.json').yami?.electronVersion
	}
];

const CATALOG_DECLARATIONS = [
	{
		name: 'editor.devDependencies.electron',
		hint: 'packages/editor/package.json',
		read: () => readJson('packages/editor/package.json').devDependencies?.electron
	},
	{
		name: 'export-electron.devDependencies.electron',
		hint: 'packages/export-electron/package.json',
		read: () => readJson('packages/export-electron/package.json').devDependencies?.electron
	},
	{
		name: 'editor.dependencies.vue',
		hint: 'packages/editor/package.json',
		read: () => readJson('packages/editor/package.json').dependencies?.vue
	},
	{
		name: 'ui-kit.devDependencies.vue',
		hint: 'packages/ui-kit/package.json',
		read: () => readJson('packages/ui-kit/package.json').devDependencies?.vue
	}
];

function collect() {
	const versions = SOURCES.map((source) => {
		let value;
		try {
			value = source.read();
		} catch {
			value = undefined;
		}
		return { name: source.name, value, hint: source.hint };
	});
	const declarations = CATALOG_DECLARATIONS.map((source) => {
		let value;
		try {
			value = source.read();
		} catch {
			value = undefined;
		}
		return { name: source.name, value, hint: source.hint };
	}).filter((entry) => entry.value !== 'catalog:');
	const missing = versions.filter((entry) => !entry.value);
	const groups = findDrift(versions);
	return {
		ok: missing.length === 0 && groups.size === 1 && declarations.length === 0,
		versions,
		missing,
		groups: [...groups.entries()],
		declarations
	};
}

function main() {
	const report = collect();

	if (AS_JSON) {
		console.log(JSON.stringify(report, null, 2));
		if (!report.ok) process.exit(1);
		return;
	}

	if (report.ok) {
		const [[value]] = report.groups;
		console.log(
			`✓ 依赖版本一致：electron ${value}（${report.versions.length} 处来源，均走 catalog）`
		);
		return;
	}

	if (report.missing.length > 0) {
		for (const entry of report.missing)
			console.error(`✗ 读不到版本：${entry.name}（${entry.hint}）`);
	}
	if (report.groups.length > 1) {
		console.error('✗ electron 版本漂移：');
		for (const [value, names] of report.groups)
			console.error(`  ${value}  ←  ${names.join(', ')}`);
	}
	if (report.declarations.length > 0) {
		console.error('✗ 以下依赖必须经 catalog 引用：');
		for (const entry of report.declarations) {
			console.error(`  ${entry.name} = ${entry.value}（${entry.hint}）`);
		}
	}
	process.exit(1);
}

function selftest() {
	const same = findDrift([
		{ name: 'a', value: '43.2.0' },
		{ name: 'b', value: '43.2.0' }
	]);
	if (same.size !== 1) {
		console.error('✗ 自证失败：一致的数据被判成漂移');
		process.exit(1);
	}
	const drift = findDrift([
		{ name: 'a', value: '43.2.0' },
		{ name: 'b', value: '43.1.0' }
	]);
	if (drift.size !== 2) {
		console.error('✗ 自证失败：漂移没被识别');
		process.exit(1);
	}
	const skipEmpty = findDrift([
		{ name: 'a', value: '43.2.0' },
		{ name: 'b', value: undefined }
	]);
	if (skipEmpty.size !== 1) {
		console.error('✗ 自证失败：缺值不应参与漂移比较');
		process.exit(1);
	}
	console.log('✓ 依赖版本守卫自证通过：一致判绿 / 漂移判红 / 缺值不误判');
}

if (process.argv.includes('--selftest')) selftest();
else main();
