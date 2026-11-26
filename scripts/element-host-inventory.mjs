// 元素宿主盘点：把「元素上挂方法」这条面的**剩余量**一次说清。
//
// 为什么需要它（口径）：`migration-ledger` 的 `element-api-attach` 只数
// `attachApi(` / `attachElementApi(` 两个名字。工厂改名成 `attachXxxApi(` 之后这一轴就恒读 0，
// 而装配面没有变小。本脚本数的是**产物**而不是历史名字：
//
//   - 宿主类型：`interface X extends HTMLElement` / `type X = HTMLElement & { … }`；
//   - 宿主工厂：`attach*Api` / `create*Api` / `*-api.ts` 里的 `create*Element`，附生产消费方；
//   - `YamiElement` 站点：分「只当 DOM 用」与「真的调宿主成员」两类（后者才是需要能力类型的）。
//
// 只读，不写盘、不 spawn。用法：node scripts/element-host-inventory.mjs [--json]
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const { codeOnly, collectFiles, readSource } = await import(
	pathToFileURL(join(ROOT, 'scripts/lib/scan.mjs')).href
);

const JSON_OUT = process.argv.includes('--json');
const CONTRACT_FILE = 'packages/ui-kit/src/utils/element-contract.ts';

const HOST_TYPE_RE =
	/export (?:interface|type) (\w+)\s*(?:=\s*HTMLElement\s*&|extends\s+HTMLElement)/g;
const FACTORY_RE = /export function (attach\w+|create\w+)\s*\(/g;
const HOST_FACTORY_NAME_RE = /^(?:attach\w*Api|create\w*Api|create\w*Element)$/;

const prodFiles = collectFiles();
const testFiles = collectFiles({ includeTests: true }).filter(
	(f) => !prodFiles.some((p) => p.rel === f.rel)
);

/** 一次性把源码与「去注释代码」读进来，后面所有匹配都在缓存上做。 */
const cache = new Map();
const sourceOf = (f) => {
	if (!cache.has(f.rel)) {
		const raw = readSource(f.full);
		cache.set(f.rel, { raw, code: codeOnly(raw) });
	}
	return cache.get(f.rel);
};

/** 某名字在哪些文件被调用（`name(` 形式，去注释后判定）。 */
const usersOf = (name, files, skipRel) => {
	const callRe = new RegExp(`\\b${name}\\s*(?:<[^>]*>)?\\s*\\(`);
	return files
		.filter((f) => f.rel !== skipRel && callRe.test(sourceOf(f).code))
		.map((f) => f.rel);
};

const hostTypes = [];
const factories = [];

for (const f of prodFiles) {
	const { code } = sourceOf(f);
	const declaresHostType = [...code.matchAll(HOST_TYPE_RE)].length > 0;
	const isApiModule = f.rel.endsWith('-api.ts');

	for (const m of code.matchAll(HOST_TYPE_RE)) {
		hostTypes.push({ name: m[1], rel: f.rel, uiKit: f.rel.startsWith('packages/ui-kit/') });
	}

	for (const m of code.matchAll(FACTORY_RE)) {
		const name = m[1];
		if (!HOST_FACTORY_NAME_RE.test(name)) continue;
		// `createDetachedElement` 一类「造个裸 div」的助手不是宿主工厂
		const isHostFactory =
			/^attach\w*Api$/.test(name) ||
			/^create\w*Api$/.test(name) ||
			declaresHostType ||
			isApiModule;
		if (!isHostFactory) continue;
		const prodUsers = usersOf(name, prodFiles, f.rel);
		const specUsers = usersOf(name, testFiles, f.rel);
		factories.push({ name, rel: f.rel, prodUsers, specUsers });
	}
}

// 宿主成员名：`YamiElementApi` 里声明的方法（用来判断某站点是不是真的在调宿主能力）。
const contract = sourceOf({ rel: CONTRACT_FILE, full: join(ROOT, CONTRACT_FILE) }).raw;
const hostMembers = new Set(
	[...contract.matchAll(/^\t(\w+)\??\s*[:(]/gm)].map((m) => m[1]).filter((n) => n !== 'content')
);

/** `YamiElement` 站点分类。 */
const yamiSites = [];
for (const f of prodFiles) {
	const { raw, code } = sourceOf(f);
	if (!/\bYamiElement\b/.test(raw)) continue;
	const refs = code.match(/\bYamiElement\b/g)?.length ?? 0;
	if (refs === 0) continue;

	const names = new Set();
	const add = (m) => names.add(m[1]);
	for (const m of code.matchAll(/(?:const|let|var)\s+(\w+)\s*:\s*YamiElement\b/g)) add(m);
	for (const m of code.matchAll(
		/(?:const|let|var)\s+(\w+)\s*(?::[^=;\n]*)?=\s*[^;\n]*?\bas\s+YamiElement\b/g
	))
		add(m);
	for (const m of code.matchAll(/^\s*(?:readonly\s+)?(\w+)\??\s*:\s*YamiElement\b/gm)) add(m);
	for (const m of code.matchAll(/\(\s*(\w+)\s*:\s*YamiElement\b/g)) add(m);

	const calls = [];
	for (const name of names) {
		const callRe = new RegExp(`\\b${name}\\s*\\.\\s*(\\w+)\\s*\\(`, 'g');
		for (const m of code.matchAll(callRe)) {
			if (!hostMembers.has(m[1])) continue;
			calls.push({ name, member: m[1], line: code.slice(0, m.index).split('\n').length });
		}
	}
	yamiSites.push({ rel: f.rel, refs, calls });
}

const mechanical = yamiSites.filter((s) => s.calls.length === 0);
const needsHost = yamiSites.filter((s) => s.calls.length > 0);
const sumRefs = (rows) => rows.reduce((s, r) => s + r.refs, 0);

const report = {
	hostTypes: hostTypes.length,
	hostTypesUiKit: hostTypes.filter((t) => t.uiKit).length,
	hostTypesEditor: hostTypes.filter((t) => !t.uiKit).length,
	factories: factories.length,
	factoriesWithoutProdUser: factories.filter((f) => f.prodUsers.length === 0).map((f) => f.name),
	yami: {
		refs: sumRefs(yamiSites),
		files: yamiSites.length,
		mechanical: { refs: sumRefs(mechanical), files: mechanical.length },
		needsHost: {
			refs: sumRefs(needsHost),
			files: needsHost.length,
			calls: needsHost.reduce((s, r) => s + r.calls.length, 0)
		}
	}
};

if (JSON_OUT) {
	console.log(
		JSON.stringify(
			{ ...report, hostTypesDetail: hostTypes, factoriesDetail: factories, yamiSites },
			null,
			2
		)
	);
	process.exit(0);
}

const pad = (s, n) => String(s).padEnd(n);

console.log('元素宿主盘点（element-host-inventory）—— 只读\n');
console.log(
	`一、宿主类型 ${report.hostTypes} 个（ui-kit ${report.hostTypesUiKit} / editor ${report.hostTypesEditor}）`
);
for (const t of hostTypes)
	console.log(`${t.uiKit ? '  uikit ' : '  editor'} ${t.name}\n         ${t.rel}`);

console.log(`\n二、宿主工厂 ${report.factories} 个`);
for (const f of factories) {
	const state = f.prodUsers.length === 0 ? '无生产消费方' : `${f.prodUsers.length} 个生产消费方`;
	console.log(`  ${pad(f.name, 28)} ${state}\n         ${f.rel}`);
	if (f.prodUsers.length > 0) console.log(`         消费: ${f.prodUsers.join(', ')}`);
	if (f.specUsers.length > 0) console.log(`         仅测试: ${f.specUsers.join(', ')}`);
}

console.log(`\n三、YamiElement 站点 ${report.yami.refs} 处 / ${report.yami.files} 文件`);
console.log(
	`  A. 只当 DOM 用（可机械换 HTMLElement）：${report.yami.mechanical.refs} 处 / ${report.yami.mechanical.files} 文件`
);
for (const s of [...mechanical].sort((a, b) => b.refs - a.refs))
	console.log(`     ${pad(s.refs, 4)} ${s.rel}`);

console.log(
	`\n  B. 真的调宿主成员（需声明能力类型）：${report.yami.needsHost.refs} 处 / ${report.yami.needsHost.files} 文件 / ${report.yami.needsHost.calls} 个调用`
);
for (const s of [...needsHost].sort((a, b) => b.calls.length - a.calls.length)) {
	const members = [...new Set(s.calls.map((c) => c.member))].join(', ');
	console.log(`     ${pad(s.refs, 4)} ${pad(s.calls.length + ' calls', 11)} ${s.rel}`);
	console.log(`          ${members}`);
}
