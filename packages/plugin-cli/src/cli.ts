/* eslint-disable no-console -- CLI 需要把构建与校验结果打印到终端 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Command, type OptionValues } from 'commander';
import pc from 'picocolors';
import { SHARED_MODULES, builtManifest, readPluginManifest, yamiPlugin } from './preset.js';
import { buildRegistryIndex, packPlugin } from './package.js';
import { registerCreateCommand } from './create.js';

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const CLI_ROOT = path.resolve(CLI_DIR, '..');
const PACKAGES_DIR = path.resolve(CLI_ROOT, '..');
const REPO_ROOT = path.resolve(PACKAGES_DIR, '..');
const EDITOR_DIR = path.join(PACKAGES_DIR, 'editor');
const PACKAGE_JSON = JSON.parse(fs.readFileSync(path.join(CLI_ROOT, 'package.json'), 'utf8')) as {
	version?: unknown;
};
const VERSION = typeof PACKAGE_JSON.version === 'string' ? PACKAGE_JSON.version : '0.0.0';

const FORBIDDEN_HOST_ACCESS: Array<[string, RegExp]> = [
	['window.__nodeRequire', /__nodeRequire\b/],
	['require()', /\brequire\s*\(/],
	['window.require', /\b(?:window|self)\s*(?:\.\s*require\b|\[\s*['"]require['"]\s*\])/],
	['process', /\bprocess\s*(?:\.|\[)/],
	['globalThis', /\bglobalThis\b/],
	['window.eval', /\b(?:window|self)\s*(?:\.\s*eval\b|\[\s*['"]eval['"]\s*\])/],
	['eval()', /\beval\s*\(/],
	['new Function()', /\bnew\s+Function\s*\(/],
	['Function()', /\bFunction\s*\(/],
	[
		'Node/Electron module import',
		/\b(?:from\s*|import\s*\(\s*|import\s+)['"`](?:node:|electron(?:\/[a-z-]+)?|@electron\/remote|fs(?:\/promises)?|path|os|child_process|cluster|dgram|dns|net|tls|http2?|https|stream|zlib|vm|module|worker_threads|readline|repl|inspector|v8|perf_hooks|async_hooks|diagnostics_channel|tty|assert|constants|timers|string_decoder|punycode|domain|crypto|util|buffer|events|url|querystring|fs-extra|yauzl|uglify-js)['"`]/
	]
];

function findForbiddenHostAccess(code: string): string | null {
	for (const [label, pattern] of FORBIDDEN_HOST_ACCESS) {
		if (pattern.test(code)) return label;
	}
	return null;
}

function collectDistFiles(root: string, prefix = ''): string[] {
	const files: string[] = [];
	for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
		const absolute = path.join(root, entry.name);
		if (entry.isDirectory()) files.push(...collectDistFiles(absolute, relative));
		else if (entry.isFile()) files.push(relative);
	}
	return files.sort((left, right) => left.localeCompare(right));
}

function resolveFrom(baseDir: string, specifier: string): string {
	const require = createRequire(path.join(baseDir, 'package.json'));
	const candidates = [baseDir, EDITOR_DIR, CLI_ROOT];
	const errors: string[] = [];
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

async function loadTool(specifier: string, baseDir: string): Promise<Record<string, unknown>> {
	const resolved = resolveFrom(baseDir, specifier);
	return (await import(pathToFileURL(resolved).href)) as Record<string, unknown>;
}

type BuildFunction = (options: Record<string, unknown>) => Promise<unknown>;
type VuePluginFactory = () => unknown;
type ViteModule = { build: BuildFunction };
type VueModule = { default?: VuePluginFactory };

async function loadBuildTools(
	pluginDir: string
): Promise<{ build: BuildFunction; vue: VuePluginFactory | null }> {
	const vite = (await loadTool('vite', pluginDir)) as unknown as ViteModule;
	let vue: VuePluginFactory | null = null;
	try {
		const pluginVue = (await loadTool('@vitejs/plugin-vue', pluginDir)) as unknown as
			| VueModule
			| VuePluginFactory;
		vue = typeof pluginVue === 'function' ? pluginVue : (pluginVue.default ?? null);
	} catch {
		vue = null;
	}
	return { build: vite.build, vue };
}

function findViteConfig(pluginDir: string): string | undefined {
	return [
		'vite.config.ts',
		'vite.config.mts',
		'vite.config.js',
		'vite.config.mjs',
		'vite.config.cjs'
	].find((name) => fs.existsSync(path.join(pluginDir, name)));
}

function copyDirectory(source: string, destination: string): void {
	if (!fs.existsSync(source)) return;
	fs.mkdirSync(destination, { recursive: true });
	for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
		const from = path.join(source, entry.name);
		const to = path.join(destination, entry.name);
		if (entry.isDirectory()) copyDirectory(from, to);
		else if (entry.isFile()) fs.copyFileSync(from, to);
	}
}

async function buildCommand(pluginDir: string): Promise<void> {
	const manifest = readPluginManifest(pluginDir);
	if (manifest.kind !== 'editor') {
		const distDir = path.join(pluginDir, 'dist');
		fs.rmSync(distDir, { recursive: true, force: true });
		const entries =
			manifest.entries &&
			typeof manifest.entries === 'object' &&
			!Array.isArray(manifest.entries)
				? (manifest.entries as Record<string, unknown>)
				: {};
		const payload = typeof entries.template === 'string' ? entries.template : './template';
		copyDirectory(path.resolve(pluginDir, payload), path.join(distDir, 'template'));
		const next = builtManifest(manifest);
		next.entries = { ...entries, template: './template' };
		fs.mkdirSync(distDir, { recursive: true });
		fs.writeFileSync(
			path.join(distDir, 'manifest.json'),
			`${JSON.stringify(next, null, '\t')}\n`
		);
		console.log(pc.green(`[yami] built plugin payload at ${distDir}`));
		return;
	}
	const { build, vue } = await loadBuildTools(pluginDir);
	const configFile = findViteConfig(pluginDir);
	if (configFile) {
		await build({ root: pluginDir, logLevel: 'info' });
	} else {
		await build({
			root: pluginDir,
			configFile: false,
			logLevel: 'info',
			plugins: [...(vue ? [vue()] : []), yamiPlugin()]
		});
	}
	console.log(pc.green(`[yami] built plugin at ${path.join(pluginDir, 'dist')}`));
}

function collectImports(code: string): string[] {
	const specifiers = new Set<string>();
	const patterns = [
		/(?:^|[;\n}])\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
		/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
	];
	for (const pattern of patterns) {
		for (const match of code.matchAll(pattern)) specifiers.add(match[1]);
	}
	return [...specifiers];
}

function packageDir(file: string): string {
	return path.dirname(file);
}

async function verifyCommand(pluginDir: string): Promise<void> {
	const allowed = new Set(Object.values(SHARED_MODULES));
	const distDir = path.join(pluginDir, 'dist');
	const manifestPath = path.join(distDir, 'manifest.json');
	const issues: string[] = [];
	if (!fs.existsSync(manifestPath)) {
		throw new Error(`[yami] 缺少 ${manifestPath}，请先运行 ymext build`);
	}
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
	if (manifest.manifestVersion !== 2) issues.push('manifest.manifestVersion 必须为 2');
	const kind = typeof manifest.kind === 'string' ? manifest.kind : '';
	if (!['editor', 'runtime', 'command', 'script'].includes(kind)) {
		issues.push('manifest.kind 必须是 editor / runtime / command / script 之一');
	}
	if (kind !== 'editor') {
		if (
			typeof manifest.template !== 'string' ||
			!/^[a-z0-9][a-z0-9._-]*$/.test(manifest.template)
		) {
			issues.push('runtime / command / script 插件必须声明合法的 template');
		}
	}
	const manifestId = typeof manifest.id === 'string' ? manifest.id : '';
	const manifestVersion = typeof manifest.version === 'string' ? manifest.version : '';
	if (!manifestId || !/^[a-z0-9][a-z0-9._-]*$/.test(manifestId)) {
		issues.push('manifest.id 非法');
	}
	if (!manifestVersion || !/^\d+\.\d+\.\d+/.test(manifestVersion)) {
		issues.push('manifest.version 必须是 x.y.z 语义化版本');
	}
	const entries =
		manifest.entries && typeof manifest.entries === 'object' && !Array.isArray(manifest.entries)
			? (manifest.entries as Record<string, unknown>)
			: {};
	if (kind === 'editor') {
		const entry = typeof entries.editor === 'string' ? entries.editor : './editor.js';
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
			const maxRawKb = Number(process.env.YAMI_PLUGIN_MAX_ENTRY_KB ?? 1024);
			const maxGzipKb = Number(process.env.YAMI_PLUGIN_MAX_ENTRY_GZIP_KB ?? 256);
			if (code.length > maxRawKb * 1024) {
				issues.push(`入口体积 ${(code.length / 1024).toFixed(1)}KB 超过基线 ${maxRawKb}KB`);
			}
			if (gzipSize > maxGzipKb * 1024) {
				issues.push(
					`入口 gzip 体积 ${(gzipSize / 1024).toFixed(1)}KB 超过基线 ${maxGzipKb}KB`
				);
			}
			console.log(
				`[yami] ${manifestId}@${manifestVersion} entry=${entry} raw=${(code.length / 1024).toFixed(1)}KB gzip=${(gzipSize / 1024).toFixed(1)}KB`
			);
		}
	} else {
		const templateEntry =
			typeof entries.template === 'string' ? entries.template : './template';
		const templatePath = path.resolve(distDir, templateEntry);
		if (!fs.existsSync(templatePath)) {
			issues.push(`模板负载不存在: ${templateEntry}`);
		}
	}
	for (const relative of collectDistFiles(distDir)) {
		if (!/\.(?:m?js|cjs)$/i.test(relative)) continue;
		if (kind !== 'editor') continue;
		const code = fs.readFileSync(path.join(distDir, relative), 'utf8');
		const violation = findForbiddenHostAccess(code);
		if (violation) issues.push(`dist/${relative} 包含禁止的宿主访问: ${violation}`);
	}
	const styleEntry = entries.style;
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

function devCommand(pluginDir: string, editorDir = EDITOR_DIR): void {
	const env = { ...process.env };
	const previous = env.YAMI_PLUGIN_DIRS ? env.YAMI_PLUGIN_DIRS.split(path.delimiter) : [];
	if (!previous.includes(pluginDir)) previous.unshift(pluginDir);
	env.YAMI_PLUGIN_DIRS = previous.filter(Boolean).join(path.delimiter);
	const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
	const child = spawn(pnpm, ['-F', '@yami/editor', 'dev'], {
		cwd: editorDir,
		env,
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});
	child.on('exit', (code) => {
		process.exitCode = code ?? 0;
	});
}

async function packCommand(pluginDir: string, out?: string, keyFile?: string): Promise<void> {
	const result = packPlugin({ dir: pluginDir, out, keyFile });
	console.log(
		`[yami] packed ${result.metadata.id}@${result.metadata.version} size=${(result.metadata.size / 1024).toFixed(1)}KB sha256=${result.metadata.sha256}`
	);
	console.log(`[yami] package ${result.outputPath}`);
	if (result.metadata.signature) {
		console.log(`[yami] signed by ${result.metadata.signature.keyId}`);
	}
}

async function indexCommand(dir: string, out?: string): Promise<void> {
	const result = buildRegistryIndex({ dir, out });
	console.log(`[yami] indexed ${result.index.plugins.length} package(s) -> ${result.outputPath}`);
}

function escapeHtml(value: unknown): string {
	return String(value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function docsPage(title: string, body: string): string {
	return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; font-family: "Segoe UI", "Microsoft YaHei", sans-serif; background: #181818; color: #ddd; line-height: 1.65; }
main { max-width: 960px; margin: 0 auto; padding: 32px 24px 64px; }
h1, h2, h3 { color: #fff; }
a { color: #7db7ff; }
code, pre { font-family: Consolas, "Cascadia Mono", monospace; background: #222; border-radius: 4px; }
code { padding: 1px 5px; }
pre { padding: 12px 14px; overflow: auto; }
table { width: 100%; border-collapse: collapse; margin: 16px 0; }
th, td { border: 1px solid #3a3a3a; padding: 8px 10px; text-align: left; vertical-align: top; }
th { background: #242424; }
nav a { margin-right: 16px; }
</style>
</head>
<body><main>
<nav><a href="index.html">作者指南</a><a href="extension-points.html">扩展点参考</a></nav>
${body}
</main></body></html>
`;
}

function docsCommand(_dir: string, out?: string): void {
	const metadataPath = path.join(PACKAGES_DIR, 'plugin-sdk/src/extension-points.json');
	const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8')) as {
		points: Array<{
			id: string;
			title: string;
			contribution: string;
			description: string;
			consumers: string;
		}>;
	};
	const outputDir = out ? path.resolve(out) : path.resolve(REPO_ROOT, 'site/plugin-docs');
	fs.mkdirSync(outputDir, { recursive: true });
	const points = metadata.points;
	const guideMarkdown = `# Yami 编辑器扩展插件作者指南

## 快速开始

\`\`\`shell
node packages/plugin-cli/bin/ymext.mjs create examples/acme-hello --id acme.hello --name "Acme Hello" --yes --no-install --no-git
cd examples/acme-hello
pnpm install
pnpm dev
\`\`\`

模板：\`vue\` / \`minimal\`（编辑器扩展），\`runtime\` / \`command\` / \`script\`（联动模板的插件，默认 template-arpg）。

## Manifest（package.json 的 yami.plugin）

\`\`\`json
{
  "manifestVersion": 2,
  "id": "acme.hello",
  "kind": "editor",
  "displayName": "Acme Hello",
  "version": "1.0.0",
  "engines": { "editor": "^1.0.0", "core": "^1.0.0", "pluginApi": "^2.0.0" },
  "permissions": ["project:read"],
  "activationEvents": ["onView:acme.hello.panel", "onCommand:acme.hello.greet"],
  "devEntry": "./src/index.ts",
  "entries": { "editor": "./dist/editor.js" },
  "contributes": {
    "commands": [{ "id": "acme.hello.greet", "title": "Acme: Greet", "keybindings": ["Mod+Alt+G"] }],
    "views": [{ "id": "acme.hello.panel", "title": "Hello", "location": "panel" }],
    "settings": []
  }
}
\`\`\`

\`kind\` 支持 \`editor\`（编辑器扩展）、\`runtime\`（模板运行时插件）、\`command\`（模板指令）、\`script\`（模板场景/界面脚本）。后三者必须声明 \`template\`（例如 \`template-arpg\`），负载通过 \`entries.template\` 指向 \`template/<lang>/...\`。旧版 \`manifestVersion: 1\` 插件会被直接拒绝。

## 入口

\`\`\`ts
import { definePlugin } from '@yami/plugin-sdk';

export default definePlugin({
  activate(ctx) {
    ctx.commands.register({ id: 'acme.hello.greet', run: () => 'hello' });
    ctx.views.register({ id: 'acme.hello.panel', component: () => import('./Panel.vue') });
  }
});
\`\`\`

生命周期：\`inactive → activating → active → deactivating → inactive\`，失败进入 \`failed\`，不兼容进入 \`incompatible\`。
每次激活创建独立 \`Scope\`，注册、事件、i18n 与存储均随停用回收；声明式贡献在激活前即可被索引，运行时注册同 id 会合并覆盖。

## 扩展点

完整列表与当前编辑器和消费方见 \`extension-points.md\` / \`extension-points.html\`；共 ${points.length} 个扩展点。

## 开发与 HMR

- 修改插件 SFC：Vue 组件 HMR，保留组件实例状态。
- 修改入口/依赖模块：插件级热重载（释放旧作用域后重新激活）。
- 修改 \`package.json\` 的 \`yami.plugin\`：dev server 监听 manifest 并推送 \`yami:plugin-manifest\`，宿主原地更新声明式贡献与入口，无需重启。
- 修改 \`plugin-host\` / \`plugin-sdk\` 源码：触发会话保留刷新（保存当前工程并在重载后恢复）。
- 扩展窗口视图区使用 KeepAlive 保留已打开视图实例状态。

## 构建、校验与分发

\`\`\`shell
ymext build   # 构建 dist/ 共享依赖外置
ymext verify  # manifest、入口、裸模块、体积与宿主访问门禁
ymext pack    # 生成 .ymext（含 integrity.json，可用 --key 做 Ed25519 签名）
ymext index   # 扫描包目录生成仓库索引 index.json
\`\`\`

编辑器「窗口 → 扩展 → 安装插件包…」通过类型化 IPC 完成 zip 解压、manifest/engines/哈希/签名校验、原子替换与回滚；停用插件时停靠视图显示占位，移除会删除磁盘版本与偏好。

## 运行时插件与指令

模板插件通过 \`runtime.plugins\` / \`runtime.commands\` / \`runtime.scripts\` 贡献运行时插件、指令与脚本，参数使用 \`RuntimeParameterSchema\`；扩展窗口「运行时」页、命令面板与事件编辑器按当前工程的 \`template\` 过滤消费。指令沿用 \`ctx.commands.register\` / \`contributes.commands\`（编辑器指令）与 \`ctx.register('runtime.commands', ...)\` / \`contributes['runtime.commands']\`（模板指令）的注册方式；部署导出会写入 \`Data/runtime-plugins.json\`。

## 安全

- 插件包必须通过 manifest/engines/integrity 校验，安装器静态拒绝 \`__nodeRequire\`、\`require()\`、\`process\`、\`globalThis\`、\`eval\`、\`new Function\` 与 \`node:\` 导入。
- 支持 Ed25519 签名包与受信任公钥（\`trustedKeys\` / \`YAMI_PLUGIN_TRUSTED_KEYS\`），可启用强制签名。
- 能力由 \`permissions\` 声明并经 \`CapabilityGuard\` 校验；插件平台源码不含 Node/Electron 直接访问，已通过类型化 IPC 网关访问插件发现与安装。
- \`npm run e2e\`/单测包含插件体积、激活/注册耗时、包大小与宿主访问基线门禁。
`;
	const pointsMarkdown = `# 扩展点参考

| 扩展点 | 名称 | 贡献类型 | 说明 | 编辑器消费 |
| --- | --- | --- | --- | --- |
${points
	.map(
		(point) =>
			`| \`${point.id}\` | ${point.title} | \`${point.contribution}\` | ${point.description} | ${point.consumers} |`
	)
	.join('\n')}
`;
	const pointsRows = points
		.map(
			(point) =>
				`<tr><td><code>${escapeHtml(point.id)}</code></td><td>${escapeHtml(point.title)}</td><td><code>${escapeHtml(point.contribution)}</code></td><td>${escapeHtml(point.description)}</td><td>${escapeHtml(point.consumers)}</td></tr>`
		)
		.join('\n');
	const guideHtml = docsPage(
		'Yami 插件作者指南',
		`<h1>Yami 编辑器扩展插件作者指南</h1>
<p>插件即独立前端工程：通过 <code>package.json</code> 的 <code>yami.plugin</code> 声明 manifest，入口使用 <code>definePlugin</code> 注册视图、命令、检查器、设置、菜单、状态栏、主题与运行时能力。</p>
<h2>快速开始</h2>
<pre>node packages/plugin-cli/bin/ymext.mjs create examples/acme-hello --id acme.hello --name "Acme Hello" --yes --no-install --no-git
cd examples/acme-hello
pnpm install
pnpm dev</pre>
<p>模板：<code>vue</code> / <code>minimal</code>（编辑器扩展），<code>runtime</code> / <code>command</code> / <code>script</code>（联动模板的插件，默认 template-arpg），更多参数见 <code>ymext create --help</code>。</p>
<h2>Manifest</h2>
<pre>{
  "manifestVersion": 2,
  "id": "acme.hello",
  "kind": "editor",
  "displayName": "Acme Hello",
  "version": "1.0.0",
  "engines": { "editor": "^1.0.0", "core": "^1.0.0", "pluginApi": "^2.0.0" },
  "permissions": ["project:read"],
  "activationEvents": ["onView:acme.hello.panel", "onCommand:acme.hello.greet"],
  "devEntry": "./src/index.ts",
  "entries": { "editor": "./dist/editor.js" }
}</pre>
<h2>入口</h2>
<pre>import { definePlugin } from '@yami/plugin-sdk';

export default definePlugin({
  activate(ctx) {
    ctx.commands.register({ id: 'acme.hello.greet', run: () => 'hello' });
    ctx.views.register({ id: 'acme.hello.panel', component: () => import('./Panel.vue') });
  }
});</pre>
<p>每次激活创建独立 <code>Scope</code>；停用依次 abort → deactivate → 释放作用域 → 回退声明式贡献。状态机：inactive / activating / active / deactivating / failed / incompatible。</p>
<p><code>kind</code> 支持 <code>editor</code>（编辑器扩展）、<code>runtime</code>（模板运行时插件）、<code>command</code>（模板指令）、<code>script</code>（模板场景/界面脚本）。后三者必须声明 <code>template</code>（例如 <code>template-arpg</code>），负载通过 <code>entries.template</code> 指向 <code>template/&lt;lang&gt;/...</code>，通过 <code>runtime.plugins</code> / <code>runtime.commands</code> / <code>runtime.scripts</code> 注册；旧版 manifestVersion: 1 插件不兼容。模板仓库在 <code>template-arpg</code> 的 <code>yami.plugins</code> 中声明插件仓库列表，组装时从仓库根 <code>plugins/</code> 注入对应语言负载。</p>
<h2>扩展点</h2>
<p>共 ${points.length} 个扩展点，详见 <a href="extension-points.html">扩展点参考</a> 或 <a href="extension-points.md">Markdown 版本</a>。</p>
<h2>HMR</h2>
<ul>
<li>SFC 修改：Vue 组件 HMR，保留实例状态。</li>
<li>入口/依赖修改：插件级热重载。</li>
<li>Manifest 修改：dev server 推送 <code>yami:plugin-manifest</code>，宿主原地更新贡献与入口。</li>
<li><code>plugin-host</code>/<code>plugin-sdk</code> 源码修改：会话保留刷新。</li>
<li>扩展窗口视图区 KeepAlive 保留多视图实例状态。</li>
</ul>
<h2>CLI 与分发</h2>
<pre>ymext build
ymext verify
ymext pack [--key private.pem]
ymext index [--dir packagesDir]</pre>
<p>扩展窗口「安装插件包…」通过类型化 IPC 完成 zip 解压、manifest/engines/integrity/签名校验、原子替换与回滚；停用插件时停靠视图显示占位。</p>
<h2>安全</h2>
<ul>
<li>安装与 verify 拒绝 <code>__nodeRequire</code>、<code>require()</code>、<code>process</code>、<code>globalThis</code>、<code>eval</code>、<code>new Function</code>、<code>node:</code> 导入。</li>
<li>支持 Ed25519 签名与受信任公钥；可强制要求签名。</li>
<li>能力由 permissions 声明并经 CapabilityGuard 校验；插件平台通过类型化 IPC 网关访问发现/安装。</li>
<li>包含体积、激活/注册耗时、包大小与宿主访问基线门禁。</li>
</ul>`
	);
	const pointsHtml = docsPage(
		'扩展点参考',
		`<h1>扩展点参考</h1>
<table><thead><tr><th>扩展点</th><th>名称</th><th>贡献类型</th><th>说明</th><th>编辑器消费</th></tr></thead><tbody>
${pointsRows}
</tbody></table>`
	);
	fs.writeFileSync(path.join(outputDir, 'index.html'), guideHtml, 'utf8');
	fs.writeFileSync(path.join(outputDir, 'extension-points.html'), pointsHtml, 'utf8');
	fs.writeFileSync(path.join(outputDir, 'author-guide.md'), guideMarkdown, 'utf8');
	fs.writeFileSync(path.join(outputDir, 'extension-points.md'), pointsMarkdown, 'utf8');
	console.log(`[yami] plugin docs generated -> ${outputDir}`);
}

const program = new Command();
program
	.name('ymext')
	.description('Yami 编辑器扩展插件 CLI：创建、开发、构建、校验、打包与文档生成')
	.version(VERSION, '-v, --version')
	.showHelpAfterError()
	.addHelpText(
		'after',
		`
示例:
  $ ymext build --dir my-plugin
  $ ymext verify --dir my-plugin
  $ ymext pack --dir my-plugin --key private.pem
  $ ymext index --dir packages --out packages/index.json
  $ ymext create --id template-arpg.damage-number --kind command --template-id template-arpg --dir plugins/damage-number --yes`
	);

const withDir = (command: Command): Command =>
	command.option('-d, --dir <directory>', '插件工程目录', process.cwd());

registerCreateCommand(program);

withDir(
	program
		.command('dev')
		.description('以开发模式启动编辑器并加载插件')
		.option('--editor-dir <directory>', '编辑器工程目录', EDITOR_DIR)
).action((options: OptionValues) => {
	devCommand(path.resolve(String(options.dir)), path.resolve(String(options.editorDir)));
});

withDir(program.command('build').description('构建插件到 dist/')).action(
	async (options: OptionValues) => {
		await buildCommand(path.resolve(String(options.dir)));
	}
);

withDir(program.command('verify').description('校验插件 manifest、入口、门禁与体积')).action(
	async (options: OptionValues) => {
		await verifyCommand(path.resolve(String(options.dir)));
	}
);

withDir(
	program
		.command('pack')
		.description('打包为 .ymext（含 integrity.json，可选 Ed25519 签名）')
		.option('-o, --out <file>', '输出文件')
		.option('-k, --key <privateKeyPem>', 'Ed25519 私钥文件')
).action(async (options: OptionValues) => {
	await packCommand(
		path.resolve(String(options.dir)),
		options.out ? path.resolve(String(options.out)) : undefined,
		options.key ? path.resolve(String(options.key)) : undefined
	);
});

program
	.command('index')
	.description('扫描插件包目录并生成仓库索引')
	.option('-d, --dir <directory>', '插件包目录', process.cwd())
	.option('-o, --out <file>', '索引输出文件')
	.action(async (options: OptionValues) => {
		await indexCommand(
			path.resolve(String(options.dir)),
			options.out ? path.resolve(String(options.out)) : undefined
		);
	});

program
	.command('docs')
	.description('生成作者指南与扩展点参考站点')
	.option('-o, --out <directory>', '输出目录')
	.action((options: OptionValues) => {
		docsCommand(process.cwd(), options.out ? path.resolve(String(options.out)) : undefined);
	});

program.configureOutput({
	outputError: (str, write) => write(pc.red(str))
});
program.action(() => program.help());

program.parseAsync(process.argv).catch((error: unknown) => {
	console.error(pc.red(error instanceof Error ? error.message : String(error)));
	process.exitCode = 1;
});
