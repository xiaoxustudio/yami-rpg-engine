#!/usr/bin/env node
// 调试 template-arpg + export-electron：委托 export-electron dev
// 自动组装/编译 template-arpg 并提供热更
// 用法：pnpm debug:template [--lang=zh-CN|en-US] [--watch] [--inspect] [--player-only]
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const devScript = path.join(repoRoot, 'packages/export-electron/scripts/dev.mjs');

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

const child = spawn(resolveNodeExecutable(), [devScript, ...process.argv.slice(2)], {
	cwd: repoRoot,
	stdio: 'inherit',
	env: process.env
});
child.on('close', (code) => process.exit(code ?? 0));
child.on('error', (error) => {
	console.error(error);
	process.exit(1);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => {
		if (!child.killed) child.kill(signal);
	});
}
