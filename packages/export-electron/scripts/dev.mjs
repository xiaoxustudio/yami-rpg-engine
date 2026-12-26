import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFromExport = createRequire(import.meta.url);
const templateRoot = path.dirname(
	requireFromExport.resolve('@open-yami/template-arpg/package.json')
);
const languages = JSON.parse(
	fs.readFileSync(path.join(templateRoot, 'languages.json'), 'utf8')
).languages;

const args = process.argv.slice(2);
const langArg = args.find((arg) => arg.startsWith('--lang='));
const lang = langArg?.slice('--lang='.length) || process.env.YAMI_TEMPLATE_LANG || 'zh-CN';
const target = languages.find((entry) => entry.id === lang);
if (!target) {
	process.stderr.write(`unknown template language: ${lang}\n`);
	process.exit(1);
}

const inspect = args.includes('--inspect');
const playerOnly = args.includes('--player-only');
const assembleDir = path.join(templateRoot, 'out', target.resource);
const assembleScript = path.join(templateRoot, 'scripts', 'assemble-template.mjs');
const reloadMarker = path.join(templateRoot, 'out', '.export-electron-reload');

function resolveNodeExecutable() {
	if (!process.versions.electron) return process.execPath;
	const executable = process.platform === 'win32' ? 'node.exe' : 'node';
	for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
		const candidate = path.join(dir, executable);
		if (!fs.existsSync(candidate)) continue;
		if (candidate.toLowerCase().includes('dsh-desktop')) continue;
		return candidate;
	}
	return process.execPath;
}

const node = resolveNodeExecutable();
const electronVitePackage = requireFromExport.resolve('electron-vite/package.json');
const electronViteBin = path.join(path.dirname(electronVitePackage), 'bin', 'electron-vite.js');

let player = null;
let watcher = null;
let launched = false;
let shuttingDown = false;

function cleanup() {
	if (shuttingDown) return;
	shuttingDown = true;
	if (watcher && !watcher.killed) watcher.kill();
	if (player && !player.killed) player.kill();
}

function launchPlayer(useReloadMarker) {
	if (launched || shuttingDown) return;
	launched = true;
	const env = {
		...process.env,
		YAMI_PLAYER_DIR: assembleDir,
		YAMI_TEMPLATE_LANG: lang
	};
	if (useReloadMarker) env.YAMI_PLAYER_RELOAD_FILE = reloadMarker;
	else delete env.YAMI_PLAYER_RELOAD_FILE;
	for (const key of Object.keys(env)) {
		if (key.toLowerCase() === 'electron_run_as_node') delete env[key];
	}
	const playerArgs = [electronViteBin, 'dev', '--sourcemap'];
	if (inspect) playerArgs.push('--inspect');
	player = spawn(node, playerArgs, {
		cwd: ROOT,
		stdio: 'inherit',
		env
	});
	player.on('close', (code) => {
		cleanup();
		process.exit(code ?? 0);
	});
}

if (playerOnly) {
	if (!fs.existsSync(path.join(assembleDir, 'index.html'))) {
		process.stderr.write(`not assembled yet: ${assembleDir}\n`);
		process.exit(1);
	}
	launchPlayer(false);
} else {
	fs.rmSync(reloadMarker, { force: true });
	watcher = spawn(node, [assembleScript, `--lang=${lang}`, '--watch', '--compile'], {
		cwd: templateRoot,
		stdio: ['ignore', 'pipe', 'inherit']
	});
	let outputBuffer = '';
	watcher.stdout.on('data', (chunk) => {
		const text = chunk.toString();
		process.stdout.write(text);
		outputBuffer += text;
		let newline = outputBuffer.indexOf('\n');
		while (newline !== -1) {
			const line = outputBuffer.slice(0, newline);
			outputBuffer = outputBuffer.slice(newline + 1);
			if (!launched && line.startsWith('watching:')) launchPlayer(true);
			if (launched && line.startsWith('ready:')) {
				fs.writeFileSync(reloadMarker, String(Date.now()));
			}
			newline = outputBuffer.indexOf('\n');
		}
	});
	watcher.on('close', (code) => {
		if (!launched) {
			cleanup();
			process.exit(code ?? 1);
		}
		if (!shuttingDown) {
			cleanup();
			process.exit(code ?? 0);
		}
	});
}
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
