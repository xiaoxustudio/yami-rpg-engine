import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readPluginManifest } from '@open-yami/plugin-cli';
import { hashFile, zipFolder } from '../../../scripts/lib/resource-pack.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = path.resolve(ROOT, '../..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const languages = JSON.parse(fs.readFileSync(path.join(ROOT, 'languages.json'), 'utf8')).languages;

const args = process.argv.slice(2);
const langArg = args.find((arg) => arg.startsWith('--lang='));
const lang = langArg ? langArg.split('=')[1] : 'zh-CN';
const watch = args.includes('--watch');
const compile = args.includes('--compile');
const pack = args.includes('--pack');
const target = languages.find((entry) => entry.id === lang);
if (!target) {
	console.error(`unknown language: ${lang}`);
	process.exit(1);
}

const RUNTIME_SCRIPT_GUID_RE = /^[0-9a-f]{16}$/;

function runtimeScriptTarget(script, id) {
	const directory = path.posix.dirname(script);
	const filename = path.posix.basename(script);
	if (/\.[0-9a-f]{16}\.\w+$/.test(filename)) return script;
	const extension = path.posix.extname(filename);
	const stem = filename.slice(0, filename.length - extension.length);
	const guid = RUNTIME_SCRIPT_GUID_RE.test(id)
		? id
		: createHash('sha256').update(`${id}:${script}`).digest('hex').slice(0, 16);
	return path.posix.join(directory, `${stem}.${guid}${extension}`);
}

function copyDir(source, destination) {
	if (!fs.existsSync(source)) return;
	fs.mkdirSync(destination, { recursive: true });
	for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
		const from = path.join(source, entry.name);
		const to = path.join(destination, entry.name);
		if (entry.isDirectory()) copyDir(from, to);
		else if (entry.isFile()) fs.copyFileSync(from, to);
	}
}

function createRuntimeExtensions(templateId) {
	return {
		schemaVersion: 2,
		template: templateId,
		plugins: [],
		commands: [],
		commandGroups: [],
		scripts: []
	};
}

async function collectTemplatePlugin(extensions, name, templateId, assembleDir) {
	const pluginDir = path.join(REPO_ROOT, 'plugins', name);
	if (!fs.existsSync(pluginDir)) {
		throw new Error(`template plugin "${name}" is missing (${pluginDir})`);
	}
	const manifest = await readPluginManifest(pluginDir);
	if (
		!manifest ||
		typeof manifest !== 'object' ||
		manifest.manifestVersion !== 2 ||
		typeof manifest.kind !== 'string' ||
		!['runtime', 'command', 'script'].includes(manifest.kind)
	) {
		throw new Error(
			`template plugin "${name}" uses an unsupported legacy plugin layout; rewrite it as an extension v2 package`
		);
	}
	if (!templateId || manifest.template !== templateId) {
		throw new Error(
			`template plugin "${name}" targets "${String(manifest.template)}" instead of "${templateId}"`
		);
	}
	const contributes =
		manifest.contributes && typeof manifest.contributes === 'object'
			? manifest.contributes
			: {};
	const runtimeScripts = [];
	const collectContribution = (key, entry, groupId) => {
		if (!entry || typeof entry !== 'object') return;
		const target =
			typeof entry.script === 'string'
				? runtimeScriptTarget(entry.script, typeof entry.id === 'string' ? entry.id : '')
				: undefined;
		extensions[key].push({
			...entry,
			...(groupId ? { groupId: entry.groupId ?? groupId } : {}),
			script: target ?? entry.script,
			pluginId: manifest.id,
			template: manifest.template
		});
		if (target && typeof entry.script === 'string') {
			runtimeScripts.push({ source: entry.script, target });
		}
	};
	for (const [point, key] of [
		['runtime.plugins', 'plugins'],
		['runtime.commands', 'commands'],
		['runtime.scripts', 'scripts']
	]) {
		const entries = contributes[point];
		if (!Array.isArray(entries)) continue;
		for (const entry of entries) collectContribution(key, entry);
	}
	const commandGroups = contributes['runtime.commandGroups'];
	if (Array.isArray(commandGroups)) {
		for (const group of commandGroups) {
			if (!group || typeof group !== 'object') continue;
			const groupMeta = { ...group };
			delete groupMeta.commands;
			extensions.commandGroups.push({
				...groupMeta,
				pluginId: manifest.id,
				template: manifest.template
			});
			if (Array.isArray(group.commands)) {
				for (const command of group.commands) {
					collectContribution('commands', command, group.id);
				}
			}
		}
	}
	let targetDir = '';
	for (const script of runtimeScripts) {
		targetDir = path.posix.dirname(script.target);
		const source = path.join(pluginDir, 'runtime', path.basename(script.source));
		if (!fs.existsSync(source)) {
			throw new Error(`template plugin "${name}" runtime script is missing: ${source}`);
		}
		const destination = path.join(assembleDir, ...script.target.split('/'));
		fs.mkdirSync(path.dirname(destination), { recursive: true });
		fs.copyFileSync(source, destination);
	}
	const assetsDir = path.join(pluginDir, 'assets');
	if (fs.existsSync(assetsDir) && targetDir) {
		const target = path.join(assembleDir, ...targetDir.split('/'));
		fs.mkdirSync(target, { recursive: true });
		for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
			if (!entry.isFile()) continue;
			fs.copyFileSync(path.join(assetsDir, entry.name), path.join(target, entry.name));
		}
	}
	process.stdout.write(`plugin: ${name} -> ${assembleDir}` + '\n');
}

async function assemble() {
	const dist = path.join(ROOT, 'dist');
	if (!fs.existsSync(path.join(dist, 'Dist', 'Script', 'runtime.js'))) {
		throw new Error('template runtime is not built; run "vite build" first');
	}
	const assembleDir = path.join(ROOT, 'out', target.resource);
	fs.rmSync(assembleDir, { recursive: true, force: true });
	copyDir(dist, assembleDir);
	for (const skip of ['index.d.ts', 'index.js']) {
		fs.rmSync(path.join(assembleDir, skip), { force: true });
	}

	const plugins = Array.isArray(pkg.yami?.plugins) ? pkg.yami.plugins : [];
	const templateId = typeof pkg.yami?.template === 'string' ? pkg.yami.template : '';
	const extensions = createRuntimeExtensions(templateId);
	await plugins.reduce(async (previous, name) => {
		await previous;
		await collectTemplatePlugin(extensions, name, templateId, assembleDir);
	}, Promise.resolve());
	const dataDir = path.join(assembleDir, 'Data');
	fs.mkdirSync(dataDir, { recursive: true });
	fs.writeFileSync(
		path.join(dataDir, 'runtime-plugins.json'),
		`${JSON.stringify(extensions, null, 2)}\n`
	);
	copyDir(path.join(ROOT, 'languages', target.id), assembleDir);
	process.stdout.write(`assembled: ${target.resource} -> ${assembleDir}` + '\n');

	if (compile) {
		const require = createRequire(import.meta.url);
		const tsc = require.resolve('typescript/bin/tsc');
		const result = spawnSync(
			process.execPath,
			[tsc, '-p', path.join(assembleDir, 'tsconfig.json')],
			{ stdio: 'inherit', cwd: ROOT }
		);
		if (result.status !== 0) process.exit(result.status ?? 1);
	}
	process.stdout.write(`ready: ${assembleDir}` + '\n');
	if (pack) {
		const zipPath = path.join(ROOT, 'build', `${target.resource}_pack.zip`);
		await zipFolder(assembleDir, zipPath, {
			kind: 'template',
			path: target.resource,
			version: pkg.version,
			minEditorVersion: pkg.yami?.minEditorVersion ?? '',
			projectVersion: pkg.yami?.projectVersion ?? ''
		});
		const hashes = await hashFile(zipPath, ['md5', 'sha1', 'sha256']);
		const entry = {
			path: target.resource,
			realPath: assembleDir,
			version: pkg.version,
			minEditorVersion: pkg.yami?.minEditorVersion ?? '',
			projectVersion: pkg.yami?.projectVersion ?? '',
			...hashes
		};
		fs.writeFileSync(
			path.join(ROOT, 'build', `${target.resource}_pack.json`),
			JSON.stringify(entry, null, 2)
		);
		process.stdout.write(`packed: ${target.resource} v${pkg.version}` + '\n');
	}
}

function runViteBuild() {
	const require = createRequire(import.meta.url);
	const vitePackage = require.resolve('vite/package.json');
	const viteBin = path.join(path.dirname(vitePackage), 'bin', 'vite.js');
	const result = spawnSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, stdio: 'inherit' });
	if (result.status !== 0) process.exit(result.status ?? 1);
}

if (watch) runViteBuild();
await assemble();

if (watch) {
	let timer = null;
	let busy = false;
	const schedule = () => {
		clearTimeout(timer);
		timer = setTimeout(async () => {
			if (busy) return schedule();
			busy = true;
			try {
				runViteBuild();
				await assemble();
			} finally {
				busy = false;
			}
		}, 300);
	};
	const watchDirs = [
		path.join(ROOT, 'src'),
		path.join(ROOT, 'public'),
		path.join(ROOT, 'languages', target.id),
		path.join(REPO_ROOT, 'plugins')
	];
	for (const dir of watchDirs) {
		if (!fs.existsSync(dir)) continue;
		fs.watch(dir, { recursive: true }, schedule);
	}
	fs.watchFile(path.join(ROOT, 'index.html'), schedule);
	process.stdout.write(`watching: ${watchDirs.join(', ')}` + '\n');
}
