#!/usr/bin/env node
/* eslint-disable no-console -- CLI 需要把构建与校验结果打印到终端 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const CLI_ROOT = path.resolve(CLI_DIR, '..');
const PACKAGES_DIR = path.resolve(CLI_ROOT, '..');
const EDITOR_DIR = path.join(PACKAGES_DIR, 'editor');

function parseArgs(argv) {
	const options = { command: '', dir: process.cwd(), out: undefined, key: undefined };
	for (let index = 0; index < argv.length; index++) {
		const arg = argv[index];
		if (arg === '--dir' || arg === '-d') {
			options.dir = path.resolve(argv[++index] ?? process.cwd());
		} else if (arg.startsWith('--dir=')) {
			options.dir = path.resolve(arg.slice('--dir='.length));
		} else if (arg === '--out' || arg === '-o') {
			options.out = path.resolve(argv[++index] ?? '');
		} else if (arg.startsWith('--out=')) {
			options.out = path.resolve(arg.slice('--out='.length));
		} else if (arg === '--key' || arg === '-k') {
			options.key = path.resolve(argv[++index] ?? '');
		} else if (arg.startsWith('--key=')) {
			options.key = path.resolve(arg.slice('--key='.length));
		} else if (!arg.startsWith('-') && !options.command) {
			options.command = arg;
		}
	}
	return options;
}

function resolveFrom(baseDir, specifier) {
	const require = createRequire(path.join(baseDir, 'package.json'));
	const candidates = [baseDir, EDITOR_DIR, CLI_ROOT];
	const errors = [];
	for (const candidate of candidates) {
		try {
			const resolved = createRequire(path.join(candidate, 'package.json')).resolve(specifier);
			if (resolved) return resolved;
		} catch (error) {
			errors.push(`${candidate}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	try {
		return require.resolve(specifier);
	} catch {
		throw new Error(
			`无法解析 ${specifier}，请安装依赖或在仓库根目录运行。\n${errors.join('\n')}`
		);
	}
}

async function loadTool(specifier, baseDir) {
	const resolved = resolveFrom(baseDir, specifier);
	return import(pathToFileURL(resolved).href);
}

async function loadBuildTools(pluginDir) {
	const vite = await loadTool('vite', pluginDir);
	const pluginVue = await loadTool('@vitejs/plugin-vue', pluginDir);
	const vue = pluginVue.default ?? pluginVue;
	return { build: vite.build, vue };
}

async function buildCommand(pluginDir) {
	const { build, vue } = await loadBuildTools(pluginDir);
	const preset = await import(pathToFileURL(path.join(CLI_ROOT, 'src/preset.mjs')).href);
	await build({
		root: pluginDir,
		configFile: false,
		logLevel: 'info',
		plugins: [vue(), preset.yamiPlugin()]
	});
	console.log(`[yami] built plugin at ${path.join(pluginDir, 'dist')}`);
}

function collectImports(code) {
	const specifiers = new Set();
	const patterns = [
		/(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
		/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
	];
	for (const pattern of patterns) {
		for (const match of code.matchAll(pattern)) specifiers.add(match[1]);
	}
	return [...specifiers];
}

function packageDir(file) {
	return path.dirname(file);
}

async function verifyCommand(pluginDir) {
	const preset = await import(pathToFileURL(path.join(CLI_ROOT, 'src/preset.mjs')).href);
	const allowed = new Set(Object.values(preset.SHARED_MODULES));
	const distDir = path.join(pluginDir, 'dist');
	const manifestPath = path.join(distDir, 'manifest.json');
	const issues = [];
	if (!fs.existsSync(manifestPath)) {
		throw new Error(`[yami] 缺少 ${manifestPath}，请先运行 yami-plugin build`);
	}
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
	if (manifest.manifestVersion !== 1) issues.push('manifest.manifestVersion 必须为 1');
	if (typeof manifest.id !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/.test(manifest.id)) {
		issues.push('manifest.id 非法');
	}
	if (typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+/.test(manifest.version)) {
		issues.push('manifest.version 必须是 x.y.z 语义化版本');
	}
	const entry = manifest.entries?.editor ?? './editor.js';
	const entryPath = path.resolve(distDir, entry);
	if (!fs.existsSync(entryPath)) {
		issues.push(`入口不存在: ${entry}`);
	} else {
		const code = fs.readFileSync(entryPath, 'utf8');
		const specifiers = collectImports(code);
		for (const specifier of specifiers) {
			if (specifier.startsWith('.') || specifier.startsWith('/')) continue;
			if (allowed.has(specifier)) continue;
			issues.push(`入口包含未共享的裸模块导入: ${specifier}`);
		}
		const gzipSize = zlib.gzipSync(Buffer.from(code)).length;
		console.log(
			`[yami] ${manifest.id}@${manifest.version} entry=${entry} raw=${(code.length / 1024).toFixed(1)}KB gzip=${(gzipSize / 1024).toFixed(1)}KB`
		);
	}
	const styleEntry = manifest.entries?.style;
	if (typeof styleEntry === 'string' && !fs.existsSync(path.resolve(distDir, styleEntry))) {
		issues.push(`样式入口不存在: ${styleEntry}`);
	}
	for (const file of fs.readdirSync(distDir)) {
		if (file === 'manifest.json') continue;
		console.log(`[yami] dist/${file}`);
	}
	if (issues.length > 0) {
		for (const issue of issues) console.error(`[yami] verify failed: ${issue}`);
		process.exitCode = 1;
		return;
	}
	console.log(`[yami] verified ${packageDir(path.join(pluginDir, 'package.json'))}`);
}

function devCommand(pluginDir) {
	const env = { ...process.env };
	const previous = env.YAMI_PLUGIN_DIRS ? env.YAMI_PLUGIN_DIRS.split(path.delimiter) : [];
	if (!previous.includes(pluginDir)) previous.unshift(pluginDir);
	env.YAMI_PLUGIN_DIRS = previous.filter(Boolean).join(path.delimiter);
	const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
	const child = spawn(pnpm, ['-F', '@yami/editor', 'dev'], {
		cwd: EDITOR_DIR,
		env,
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});
	child.on('exit', (code) => {
		process.exitCode = code ?? 0;
	});
}

async function packCommand(pluginDir, out, keyFile) {
	const pack = await import(pathToFileURL(path.join(CLI_ROOT, 'src/package.mjs')).href);
	const result = pack.packPlugin({ dir: pluginDir, out, keyFile });
	console.log(
		`[yami] packed ${result.metadata.id}@${result.metadata.version} size=${(result.metadata.size / 1024).toFixed(1)}KB sha256=${result.metadata.sha256}`
	);
	console.log(`[yami] package ${result.outputPath}`);
	if (result.metadata.signature) {
		console.log(`[yami] signed by ${result.metadata.signature.keyId}`);
	}
}

async function indexCommand(dir, out) {
	const pack = await import(pathToFileURL(path.join(CLI_ROOT, 'src/package.mjs')).href);
	const result = pack.buildRegistryIndex({ dir, out });
	console.log(`[yami] indexed ${result.index.plugins.length} package(s) -> ${result.outputPath}`);
}

const options = parseArgs(process.argv.slice(2));
try {
	switch (options.command) {
		case 'build':
			await buildCommand(options.dir);
			break;
		case 'verify':
			await verifyCommand(options.dir);
			break;
		case 'dev':
			devCommand(options.dir);
			break;
		case 'pack':
			await packCommand(options.dir, options.out, options.key);
			break;
		case 'index':
			await indexCommand(options.dir, options.out);
			break;
		default:
			console.log(
				'用法: yami-plugin <dev|build|verify|pack|index> [--dir <dir>] [--out <file>] [--key <privateKeyPem>]'
			);
			process.exitCode = options.command ? 1 : 0;
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
