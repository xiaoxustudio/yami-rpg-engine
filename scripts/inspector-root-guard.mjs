#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectFiles, countCodeMatches, readSource } from './lib/scan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INSPECTOR_DIR = join('packages', 'editor', 'src', 'components', 'inspector');
const SRC_DIR = join('packages', 'editor', 'src');
const BASELINE_FILE = join(ROOT, 'scripts', 'inspector-pick-baseline.json');
const updateBaseline = process.argv.includes('--update-baseline');

const inspectorFiles = collectFiles({ dirs: [INSPECTOR_DIR], includeTests: false });
const offenders = [];
let rootReads = 0;
for (const { full, rel } of inspectorFiles) {
	const n = countCodeMatches(readSource(full), /\.root\b/g);
	if (n === 0) continue;
	rootReads += n;
	offenders.push({ rel, hits: n });
}
offenders.sort((a, b) => b.hits - a.hits || a.rel.localeCompare(b.rel));

const srcFiles = collectFiles({ dirs: [SRC_DIR], includeTests: false });
const pickFiles = new Map();
let handlePick = 0;
for (const { full, rel } of srcFiles) {
	const src = readSource(full);
	const picks = countCodeMatches(src, /\.pick\(/g);
	if (picks > 0) pickFiles.set(rel, picks);
	handlePick += countCodeMatches(src, /\.pickHandle\(/g);
}
const pickTotal = [...pickFiles.values()].reduce((sum, n) => sum + n, 0);

console.log('inspector root 守卫（EngineNodeHandle 契约）');
console.log(`  inspector 目录：${inspectorFiles.length} 文件`);
console.log(`  root 读取：${rootReads} 处 / ${offenders.length} 文件（要求 0）`);
console.log(`  pick 消费方：${pickTotal} 处 / ${pickFiles.size} 文件；pickHandle ${handlePick} 处`);

if (updateBaseline) {
	const files = Object.fromEntries(
		[...pickFiles.entries()].sort(([a], [b]) => a.localeCompare(b))
	);
	writeFileSync(BASELINE_FILE, JSON.stringify({ total: pickTotal, files }, null, '\t') + '\n');
	console.log(`\nbaseline: 已写入 ${BASELINE_FILE}（${pickTotal} 处）`);
}

let baselineOk = true;
if (!updateBaseline) {
	if (!existsSync(BASELINE_FILE)) {
		console.log(
			'\n  ⚠ 缺少 pick 基线：先执行 node scripts/inspector-root-guard.mjs --update-baseline'
		);
		baselineOk = false;
	} else {
		const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8'));
		const baselineFiles = baseline.files ?? {};
		const increases = [];
		for (const [rel, n] of pickFiles) {
			const limit = baselineFiles[rel];
			if (limit === undefined) increases.push({ rel, from: 0, to: n });
			else if (n > limit) increases.push({ rel, from: limit, to: n });
		}
		const decreases = [];
		for (const [rel, n] of Object.entries(baselineFiles)) {
			const current = pickFiles.get(rel) ?? 0;
			if (current < n) decreases.push({ rel, from: n, to: current });
		}
		console.log(
			`  基线：${baseline.total ?? '?'} 处；降低 ${decreases.length} 文件，上升 ${increases.length} 文件`
		);
		if (increases.length > 0) {
			baselineOk = false;
			for (const { rel, from, to } of increases) console.log(`    ✗ ${rel}: ${from} → ${to}`);
		}
	}
}

if (offenders.length > 0) {
	console.log('\n  root 读取仍存在：');
	for (const { rel, hits } of offenders) console.log(`    ${rel}: ${hits}`);
	console.log('\n  inspector 侧请改用控件实例/EngineNodeHandle，不要读 .root。');
	process.exit(1);
}
if (!baselineOk) {
	console.log('\n  pick 站点超出基线：迁移后可用 --update-baseline 固化，新增站点必须先迁移。');
	process.exit(1);
}
if (!updateBaseline) console.log('\n✓ inspector 侧 root 读取为 0；pick 站点未超过基线。');
