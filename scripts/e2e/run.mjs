#!/usr/bin/env node
/**
 * 真机端到端冒烟（E2E）—— 启动真正的 Electron 编辑器，走一遍黄金路径。
 *
 * 为什么要有它：`src/**` 的 418 个 spec 全在 jsdom / node 里跑，CI 也从不启动 Electron。
 * 而 2026-10 连续修的那批 bug（懒挂载窗口首次打开丢数据、`copyProgress` 二次打开崩溃、
 * inspector 晚初始化、共享分组没进当前页）**只在真机时序下复现**，jsdom 兜不住。
 * 这里覆盖的正是那类「装得起来≠跑得起来」的失败：
 *
 *   ① 主进程能起来、渲染进程能拿到 CDP target（打包产物 + preload + IPC 全链路活着）；
 *   ② 首页能渲染出最近项目卡片（配置读取 + i18n + 布局管理器就位）；
 *   ③ 能真正打开一份工程并切到 directory 工作区（文件树 / manifest / store 初始化全跑通）；
 *   ④ 两个**懒挂载**工具窗口首次打开后控件已接线（历史崩溃点，见 CONTRIBUTING 检查清单）；
 *   ⑤ 启动时间线有界（挂死检测，同时把 `__BOOT_MARKS__` 打进报告做趋势）；
 *   ⑥ 页面没有未捕获异常（`Uncaught` / `Unhandled` / `TypeError` / `ENOENT`）。
 *
 * 用法：
 *   pnpm e2e                     # 先 build:vite 再跑（CI 用这条）
 *   pnpm e2e --no-build          # 复用现有 dist/（本地迭代最快）
 *   pnpm e2e --keep              # 保留临时 HOME/工程，失败排查用
 *   pnpm e2e --timeout=180000    # 整体超时（默认 300s；含一次 build:vite）
 *
 * 为什么不引 Playwright：见 CONTRIBUTING「端到端（E2E）与截图对比：当前不进 CI」——
 * 本机与 CI 都没有 `@playwright/test` 与浏览器二进制，装不上会把流水线拖红。
 * Electron 二进制随 `pnpm install` 就有了，所以这条路零额外依赖。
 * 也正因为它有「起真机」的成本，它**不进 `.github/workflows/ci.yml` 的必跑门禁**，
 * 而是独立的 `.github/workflows/e2e.yml`（可手动触发），与上面的既定约定一致。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { connect, sleep } from './lib/cdp.mjs';
import { getFreePort, prepareWorkspace, REPO_ROOT } from './lib/fixture.mjs';
import { launchEditor } from './lib/launch.mjs';

const EDITOR_DIR = path.join(REPO_ROOT, 'packages/editor');
const ARTIFACT_DIR = path.join(REPO_ROOT, 'scripts/e2e/.artifacts');
/** 挂死阈值：不是性能门槛，只是「启动没卡死」的兜底。真实耗时进报告看趋势。 */
const BOOT_CEILING_MS = 30000;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name, fallback) => {
	const hit = argv.find((arg) => arg.startsWith(`--${name}=`));
	return hit ? hit.slice(name.length + 3) : fallback;
};

const options = {
	build: !flag('no-build'),
	keep: flag('keep'),
	timeoutMs: Number(value('timeout', 300000)),
	openTimeoutMs: Number(value('open-timeout', 90000)),
	// 自测：故意造一个打不开的工程，断言本脚本会红。门禁不能自证就是摆设。
	selftest: flag('selftest'),
	// 启动预算：默认 ×4（只看数量级退化），基线由 --write-boot-baseline 生成。
	budgetFactor: Number(value('budget-factor', 5)),
	writeBootBaseline: flag('write-boot-baseline')
};

const results = [];
let failed = false;

function log(message) {
	console.log(message);
}

async function step(name, fn) {
	const started = Date.now();
	try {
		const detail = await fn();
		const ms = Date.now() - started;
		results.push({ name, ok: true, ms, detail });
		log(`  ✓ ${name}（${ms}ms）${detail ? ` — ${detail}` : ''}`);
		return true;
	} catch (error) {
		failed = true;
		const ms = Date.now() - started;
		results.push({ name, ok: false, ms, error: String(error?.message ?? error) });
		log(`  ✗ ${name}（${ms}ms）— ${error?.message ?? error}`);
		return false;
	}
}

function assert(condition, message) {
	if (!condition) throw new Error(message);
}

async function ensureBuild() {
	if (!options.build) return '跳过（--no-build）';
	const started = Date.now();
	const run = spawnSync('pnpm', ['-F', '@yami/editor', 'build:vite'], {
		cwd: REPO_ROOT,
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});
	assert(run.status === 0, `build:vite 失败（退出码 ${run.status}）`);
	return `${Math.round((Date.now() - started) / 1000)}s`;
}

async function ensureArtifacts() {
	for (const relative of [
		'dist/index.html',
		'dist-electron/main.js',
		'dist-electron/preload.js'
	]) {
		const target = path.join(EDITOR_DIR, relative);
		await fs.access(target).catch(() => {
			throw new Error(
				`缺少构建产物 packages/editor/${relative}；先跑 \`pnpm -F @yami/editor build:vite\` 或去掉 --no-build`
			);
		});
	}
}

/** 页面里的「工程是否已切到工作区」探针：页面切换由布局管理器控制，没有路由可查。 */
const ACTIVE_WORKSPACE = `(() => {
	const manager = document.getElementById('workspace-page-manager');
	if (!manager) return null;
	const frame = [...manager.children].find(
		(child) => child.classList.contains('visible') && child.getAttribute('value') !== 'home'
	);
	return frame ? frame.getAttribute('value') : null;
})()`;

/** 懒挂载窗口「控件已接线」的判据与 deferred-window-smoke.spec.ts 保持同一份类名清单。 */
const CONTROL_CLASSES =
	'.select-box,.custom-box,.text-box,.number-box,.text-area,.check-box,.radio-box,.page-manager,.common-list,.color-box,.slider-box';

async function main() {
	const startedAt = Date.now();
	await fs.mkdir(ARTIFACT_DIR, { recursive: true });

	log('');
	log('Yami RPG Editor — 真机 E2E 冒烟');
	log(`  平台 ${process.platform} / Electron 真机 / 零额外依赖`);
	log('');

	// 起真机之前先验 fixture 的 schema 版本：fixture 旧了会以「工程打不开 / 版本弹窗」
	// 的形式失败，排查成本很高（四处版本来源的约定见 fixture-check.mjs 头部）。
	await step('fixture 与工程 schema 版本一致', async () => {
		const check = spawnSync(
			process.execPath,
			[path.join(REPO_ROOT, 'scripts/e2e/fixture-check.mjs')],
			{
				cwd: REPO_ROOT,
				encoding: 'utf8'
			}
		);
		assert(check.status === 0, (check.stderr || check.stdout || '').trim());
		return (check.stdout ?? '').trim();
	});
	if (failed) return;

	const workspace = await prepareWorkspace({
		keep: options.keep,
		sabotage: options.selftest
	});
	const port = await getFreePort();
	let editor = null;
	let cdp = null;

	const hardTimeout = setTimeout(async () => {
		log(`\n✗ 整体超时（${options.timeoutMs}ms），强制收摊`);
		await editor?.stop();
		process.exit(1);
	}, options.timeoutMs);
	hardTimeout.unref?.();

	try {
		await step('构建产物就位', async () => {
			const built = await ensureBuild();
			await ensureArtifacts();
			return built;
		});

		let demoPackagePath = '';
		let playerProjectPath = '';
		await step('构建并打包示例扩展', async () => {
			const demoDir = path.join(REPO_ROOT, 'examples/demo-plugin');
			const cli = path.join(REPO_ROOT, 'packages/plugin-cli/bin/yami-plugin.mjs');
			const built = spawnSync(process.execPath, [cli, 'build', '--dir', demoDir], {
				cwd: REPO_ROOT,
				encoding: 'utf8'
			});
			assert(
				built.status === 0,
				`示例插件构建失败：${(built.stderr || built.stdout || '').trim()}`
			);
			const out = path.join(workspace.root, 'demo.hello-1.0.0.yami-plugin');
			const packed = spawnSync(
				process.execPath,
				[cli, 'pack', '--dir', demoDir, '--out', out],
				{
					cwd: REPO_ROOT,
					encoding: 'utf8'
				}
			);
			assert(
				packed.status === 0,
				`示例插件打包失败：${(packed.stderr || packed.stdout || '').trim()}`
			);
			assert(await fs.stat(out).then((stat) => stat.isFile()), '示例插件包不存在');
			demoPackagePath = out;
			return 'demo.hello@1.0.0 (.yami-plugin)';
		});

		await step('准备玩家窗口工程', async () => {
			playerProjectPath = path.join(workspace.root, 'player-project');
			await fs.mkdir(path.join(playerProjectPath, 'Data'), { recursive: true });
			await fs.writeFile(
				path.join(playerProjectPath, 'Data/config.json'),
				JSON.stringify({
					window: { title: 'E2E Player', width: 640, height: 480 }
				})
			);
			await fs.writeFile(
				path.join(playerProjectPath, 'index.html'),
				`<!doctype html>
<html>
<body>
<script>
try {
	const fs = require('fs');
	const path = require('path');
	const dir = __dirname;
	fs.writeFileSync(path.resolve(dir, 'player-ok.txt'), 'ok');
	let outside = 'blocked';
	try {
		fs.readFileSync(path.resolve(dir, '..', 'outside.txt'));
		outside = 'allowed';
	} catch {}
	window.__playerResult = {
		dir,
		file: fs.readFileSync(path.resolve(dir, 'player-ok.txt'), 'utf8'),
		outside,
		hasYami: typeof window.yami,
		hasNodeRequire: typeof window.__nodeRequire,
		hasProcess: typeof process,
		hasRequire: typeof require,
		bufferBytes: Buffer.from(new Uint8Array([65, 66])).byteLength
	};
} catch (error) {
	window.__playerResult = { error: String((error && error.stack) || error) };
}
</script>
</body>
</html>`
			);
			return 'player-project';
		});

		await step('启动 Electron（隔离 HOME）', async () => {
			editor = await launchEditor({
				home: workspace.home,
				workspaceRoot: workspace.root,
				port
			});
			return `pid=${editor.child.pid} port=${port}`;
		});
		if (failed) return;

		await step('接入渲染进程（CDP）', async () => {
			cdp = await connect(port, { timeoutMs: 60000 });
			return cdp.page.url.replace(/^.*packages[\\/]editor[\\/]/, '');
		});
		if (failed) return;

		await step('编辑器主世界：Node 全局已移除，兼容层可用', async () => {
			const env = await cdp.evaluate(`({
				require: typeof window.require,
				process: typeof window.process,
				nodeRequire: typeof window.__nodeRequire,
				yami: typeof window.yami
			})`);
			assert(env.require === 'undefined', '编辑器主世界仍存在 require');
			assert(env.process === 'object', '编辑器主世界缺少 process 兼容层');
			assert(env.nodeRequire === 'function', '编辑器主世界缺少 __nodeRequire 兼容层');
			assert(env.yami === 'object', '编辑器主世界缺少 yami 桥');
			return `require=${env.require} process=${env.process} bridge=ok`;
		});

		await step('安装插件包（IPC + 完整性/引擎校验）', async () => {
			const result = await cdp.evaluate(
				`window.yami.invoke.pluginInstall({ path: ${JSON.stringify(demoPackagePath)} })`
			);
			assert(
				result && result.ok,
				`插件包安装失败：${result && result.error ? result.error : 'unknown'}`
			);
			const installed = await cdp.evaluate(`window.yami.invoke.pluginListInstalled()`);
			assert(
				Array.isArray(installed) &&
					installed.some((item) => item.id === 'demo.hello' && item.version === '1.0.0'),
				'安装后插件列表中没有 demo.hello@1.0.0'
			);
			return `${result.pluginId}@${result.version} updated=${Boolean(result.updated)}`;
		});

		await step('首页就绪（启动时间线 home-visible）', async () => {
			const ready = await cdp.waitFor(
				`Array.isArray(window.__BOOT_MARKS__) && window.__BOOT_MARKS__.some((mark) => mark.name === 'home-visible')`,
				{ timeoutMs: 60000 }
			);
			assert(ready, '启动 60s 内没有出现 home-visible 打点（主进程或渲染进程挂死）');
			return 'home-visible';
		});

		await step('最近项目卡片渲染', async () => {
			const count = await cdp.waitFor(
				`document.querySelectorAll('#home-recent-list .home-recent-item').length || false`,
				{ timeoutMs: 30000 }
			);
			assert(count, '首页没有渲染出最近项目卡片（config.json 读取或 home 组件失败）');
			return `${count} 张卡片`;
		});

		await step('关闭启动期更新/资源弹窗', async () => {
			const closed = await cdp.evaluate(`(() => {
				const ids = ['resource', 'confirmation'];
				const result = [];
				for (const id of ids) {
					if (document.querySelector('.window-frame.open#' + id)) {
						window.Window.close(id);
						result.push(id);
					}
				}
				return result;
			})()`);
			await sleep(300);
			return closed.length ? closed.join(' + ') : '无弹窗';
		});

		await step('打开工程 → directory 工作区', async () => {
			const clicked = await cdp.evaluate(`(() => {
				const items = [...document.querySelectorAll('#home-recent-list .home-recent-item')];
				const item = items.find((el) => (el.textContent || '').includes('e2e-fixture')) ?? items[0];
				if (!item) return 'no-item';
				item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
				item.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
				item.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 }));
				return 'clicked';
			})()`);
			assert(clicked === 'clicked', '找不到可点击的最近项目卡片');

			const workspaceName = await cdp.waitFor(`(${ACTIVE_WORKSPACE}) === 'directory'`, {
				timeoutMs: options.openTimeoutMs
			});
			const actual = await cdp.evaluate(ACTIVE_WORKSPACE);
			if (!workspaceName) {
				const diag = await cdp.evaluate(`(() => ({
					progress: document.querySelector('#windowProgress')?.className ?? null,
					openWindows: [...document.querySelectorAll('.window-frame.open')].map((el) => el.id),
					marks: (window.__BOOT_MARKS__ ?? []).map((mark) => mark.name).slice(-12)
				}))()`);
				throw new Error(
					`工程没有切到 directory 工作区（当前：${actual ?? '仍在 home / 未渲染'}；诊断：${JSON.stringify(diag)}）`
				);
			}

			const tree = await cdp.evaluate(
				`document.querySelectorAll('#workspace-page-manager .group').length`
			);
			assert(tree > 0, 'directory 工作区没有渲染出任何分组（布局壳没起来）');
			return `groups=${tree}`;
		});

		await step('编辑器域就绪（editors-ready）', async () => {
			// 工具窗口属于编辑器外壳：`initEditors` / `initTools` 跑完之前打开，窗口激活会撞上
			// 尚未接线的 Title 元素 API（实测打出 `Title.pointermove is not a function`）。
			// 产品侧对这条路径自己 try/catch 了，不算崩溃；但不先等就绪会让「无未捕获异常」假红。
			const ready = await cdp.waitFor(
				`Array.isArray(window.__BOOT_MARKS__) && window.__BOOT_MARKS__.some((mark) => mark.name === 'editors-ready')`,
				{ timeoutMs: 90000 }
			);
			assert(ready, '90s 内没有出现 editors-ready 打点');
			return 'editors-ready';
		});

		await step('玩家窗口：受限 preload 与文件根目录隔离', async () => {
			await cdp.evaluate(
				`window.yami.send.createPlayerWindow(${JSON.stringify(playerProjectPath)})`
			);
			const player = await connect(port, {
				timeoutMs: 30000,
				match: (target) => target.url.includes('player-project')
			});
			try {
				const result = await player.waitFor('window.__playerResult', {
					timeoutMs: 20000
				});
				assert(result && !result.error, `玩家窗口执行失败：${result?.error ?? 'unknown'}`);
				assert(result.file === 'ok', '玩家窗口 fs 读写不可用');
				assert(result.outside === 'blocked', '玩家窗口 fs 可以访问允许根目录之外');
				assert(result.hasYami === 'undefined', '玩家窗口暴露了编辑器 window.yami');
				assert(result.hasNodeRequire === 'undefined', '玩家窗口暴露了 __nodeRequire');
				assert(result.hasRequire === 'function', '玩家窗口缺少 require 兼容层');
				assert(result.hasProcess === 'object', '玩家窗口缺少 process 兼容层');
				assert(result.bufferBytes === 2, '玩家窗口 Buffer 兼容层异常');
				await player.evaluate(`window.close()`).catch(() => undefined);
				return `dir=${result.dir} fs=ok outside=blocked`;
			} finally {
				player.close();
			}
		});

		await step('扩展宿主窗口：懒激活内置插件、执行命令并渲染视图', async () => {
			await cdp.evaluate(`(() => { window.Window.openWith('extensions'); return true; })()`);
			const listed = await cdp.waitFor(
				`(() => { const items = [...document.querySelectorAll('.extensions-item')]; return items.some((item) => (item.textContent || '').includes('Yami Built-in')); })()`,
				{ timeoutMs: 30000 }
			);
			assert(listed, '扩展窗口没有列出内置插件 Yami Built-in');

			const openedCommandTab = await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /命令|Commands?/i.test(el.textContent || ''));
				if (!tab) return false;
				tab.click();
				return true;
			})()`);
			assert(openedCommandTab, '扩展窗口找不到命令页签');
			const commandRowReady = await cdp.waitFor(
				`[...document.querySelectorAll('.extensions-row')].some((el) => (el.textContent || '').includes('yami.builtin.about'))`,
				{ timeoutMs: 15000 }
			);
			assert(commandRowReady, '命令页没有列出 yami.builtin.about');
			await cdp.evaluate(`(() => {
				const row = [...document.querySelectorAll('.extensions-row')].find((el) => (el.textContent || '').includes('yami.builtin.about'));
				row.querySelector('button').click();
				return true;
			})()`);
			const output = await cdp.waitFor(
				`(() => { const pre = document.querySelector('.extensions-output pre'); return !!(pre && pre.textContent.includes('"pluginApi"')); })()`,
				{ timeoutMs: 20000 }
			);
			assert(output, '内置命令执行后没有产生输出（懒激活或命令执行失败）');
			const statusItem = await cdp.waitFor(
				`(() => { const bar = document.querySelector('.yami-status-bar'); return !!(bar && /扩展宿主就绪|Extension host ready/.test(bar.textContent || '')); })()`,
				{ timeoutMs: 20000 }
			);
			assert(statusItem, '状态栏没有渲染内置插件的 statusBar 贡献');

			await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /设置|Settings?/i.test(el.textContent || ''));
				tab.click();
				return true;
			})()`);
			const customField = await cdp.waitFor(
				`!!document.querySelector('.extensions-setting .builtin-accent-field')`,
				{ timeoutMs: 20000 }
			);
			assert(customField, '设置页没有渲染插件注册的 inspector.fields 自定义字段');

			const openedViewsTab = await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /视图|Views?/i.test(el.textContent || ''));
				if (!tab) return false;
				tab.click();
				return true;
			})()`);
			assert(openedViewsTab, '扩展窗口找不到视图页签');
			const viewRowReady = await cdp.waitFor(
				`[...document.querySelectorAll('.extensions-row')].some((el) => (el.textContent || '').includes('yami.builtin.welcome'))`,
				{ timeoutMs: 15000 }
			);
			assert(viewRowReady, '视图页没有列出 yami.builtin.welcome');
			await cdp.evaluate(`(() => {
				const row = [...document.querySelectorAll('.extensions-row')].find((el) => (el.textContent || '').includes('yami.builtin.welcome'));
				const button = [...row.querySelectorAll('button')].find((btn) => /停靠|Dock/i.test(btn.textContent || ''));
				button.click();
				return true;
			})()`);
			const docked = await cdp.waitFor(
				`!!document.querySelector('.group .plugin-view-host .builtin-welcome-title')`,
				{ timeoutMs: 20000 }
			);
			assert(docked, '停靠到布局后插件视图没有渲染');
			await cdp.evaluate(`(() => {
				const row = [...document.querySelectorAll('.extensions-row')].find((el) => (el.textContent || '').includes('yami.builtin.welcome'));
				const button = [...row.querySelectorAll('button')].find((btn) => /打开|Open/i.test(btn.textContent || ''));
				button.click();
				return true;
			})()`);
			const viewTitle = await cdp.waitFor(
				`(() => { const title = document.querySelector('.extensions-stage .builtin-welcome-title'); return title ? (title.textContent || '').trim() : false; })()`,
				{ timeoutMs: 20000 }
			);
			assert(viewTitle, '欢迎视图没有渲染出 .builtin-welcome-title');
			await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /概览|Overview/i.test(el.textContent || ''));
				if (tab) tab.click();
				const item = [...document.querySelectorAll('.extensions-item')].find((el) => (el.textContent || '').includes('Yami Built-in'));
				if (item) item.click();
				return true;
			})()`);
			const disableReady = await cdp.waitFor(
				`[...document.querySelectorAll('.extensions-actions .extensions-button')].some((btn) => /停用|Disable/i.test(btn.textContent || ''))`,
				{ timeoutMs: 15000 }
			);
			assert(disableReady, '扩展概览没有停用按钮');
			await cdp.evaluate(`(() => {
				const btn = [...document.querySelectorAll('.extensions-actions .extensions-button')].find((el) => /停用|Disable/i.test(el.textContent || ''));
				btn.click();
				return true;
			})()`);
			const placeholder = await cdp.waitFor(
				`(() => { const host = document.querySelector('.group .plugin-view-host'); return !!(host && host.querySelector('.plugin-view-placeholder .plugin-view-button') && !host.querySelector('.builtin-welcome-title')); })()`,
				{ timeoutMs: 20000 }
			);
			assert(placeholder, '插件停用后停靠视图没有显示占位');
			await cdp.evaluate(`(() => {
				const btn = document.querySelector('.group .plugin-view-placeholder .plugin-view-button');
				btn.click();
				return true;
			})()`);
			const restored = await cdp.waitFor(
				`!!document.querySelector('.group .plugin-view-host .builtin-welcome-title')`,
				{ timeoutMs: 20000 }
			);
			assert(restored, '重新启用插件后停靠视图没有恢复');
			await cdp.evaluate(`window.Window.close('extensions'); true`);
			return `command=ok + view「${viewTitle}」 + dock placeholder`;
		});

		await step('命令面板：打开、筛选并执行插件命令', async () => {
			await cdp.evaluate(
				`(() => { window.Window.openWith('commandPalette'); return true; })()`
			);
			const listed = await cdp.waitFor(
				`(() => {
					const input = document.querySelector('#commandPalette .command-palette-input');
					const items = document.querySelectorAll('#commandPalette .command-palette-item');
					return !!(input && items.length > 0);
				})()`,
				{ timeoutMs: 30000 }
			);
			assert(listed, '命令面板没有列出任何命令');
			await cdp.evaluate(`(() => {
				const input = document.querySelector('#commandPalette .command-palette-input');
				input.value = 'yami.builtin.about';
				input.dispatchEvent(new Event('input', { bubbles: true }));
				return true;
			})()`);
			const filtered = await cdp.waitFor(
				`(() => {
					const items = [...document.querySelectorAll('#commandPalette .command-palette-item')];
					return items.length === 1 && (items[0].textContent || '').includes('yami.builtin.about');
				})()`,
				{ timeoutMs: 10000 }
			);
			assert(filtered, '命令面板筛选后没有只剩目标命令');
			await cdp.evaluate(`(() => {
				const input = document.querySelector('#commandPalette .command-palette-input');
				input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
				return true;
			})()`);
			const output = await cdp.waitFor(
				`(() => {
					const out = document.querySelector('#commandPalette .command-palette-output');
					return !!(out && (out.textContent || '').includes('"pluginApi"'));
				})()`,
				{ timeoutMs: 20000 }
			);
			assert(output, '命令面板执行命令后没有输出');
			await cdp.evaluate(`window.Window.close('commandPalette'); true`);
			return 'filtered + executed';
		});

		await step('已安装扩展：从 profile 加载、激活并渲染', async () => {
			await cdp.evaluate(`(() => { window.Window.openWith('extensions'); return true; })()`);
			const listed = await cdp.waitFor(
				`(() => { const items = [...document.querySelectorAll('.extensions-item')]; return items.some((item) => (item.textContent || '').includes('Demo: Hello Yami')); })()`,
				{ timeoutMs: 30000 }
			);
			assert(listed, '扩展窗口没有列出已安装插件 Demo: Hello Yami');

			const badge = await cdp.evaluate(`(() => {
				const item = [...document.querySelectorAll('.extensions-item')].find((el) => (el.textContent || '').includes('Demo: Hello Yami'));
				const badgeEl = item && item.querySelector('.extensions-badge');
				return badgeEl ? (badgeEl.textContent || '').trim() : '';
			})()`);
			assert(/已安装|Installed/.test(badge), `已安装插件没有显示已安装标记：${badge}`);

			await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /视图|Views?/i.test(el.textContent || ''));
				tab.click();
				return true;
			})()`);
			const viewRowReady = await cdp.waitFor(
				`[...document.querySelectorAll('.extensions-row')].some((el) => (el.textContent || '').includes('demo.hello.panel'))`,
				{ timeoutMs: 15000 }
			);
			assert(viewRowReady, '视图页没有列出 demo.hello.panel');
			await cdp.evaluate(`(() => {
				const row = [...document.querySelectorAll('.extensions-row')].find((el) => (el.textContent || '').includes('demo.hello.panel'));
				const button = [...row.querySelectorAll('button')].find((btn) => /打开|Open/i.test(btn.textContent || ''));
				button.click();
				return true;
			})()`);
			const rendered = await cdp.waitFor(
				`(() => { const el = document.querySelector('.extensions-stage .demo-panel-message'); return el ? (el.textContent || '').trim() : false; })()`,
				{ timeoutMs: 30000 }
			);
			assert(rendered, '已安装插件的 Hello Panel 没有渲染');

			await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /命令|Commands?/i.test(el.textContent || ''));
				tab.click();
				return true;
			})()`);
			const commandRowReady = await cdp.waitFor(
				`[...document.querySelectorAll('.extensions-row')].some((el) => (el.textContent || '').includes('demo.hello.greet'))`,
				{ timeoutMs: 15000 }
			);
			assert(commandRowReady, '命令页没有列出 demo.hello.greet');
			await cdp.evaluate(`(() => {
				const row = [...document.querySelectorAll('.extensions-row')].find((el) => (el.textContent || '').includes('demo.hello.greet'));
				row.querySelector('button').click();
				return true;
			})()`);
			const output = await cdp.waitFor(
				`(() => { const pre = document.querySelector('.extensions-output pre'); return !!(pre && (pre.textContent || '').includes('"message"')); })()`,
				{ timeoutMs: 20000 }
			);
			assert(output, '已安装插件命令执行后没有输出');
			const openedRuntimeTab = await cdp.evaluate(`(() => {
				const tab = [...document.querySelectorAll('.extensions-tab')].find((el) => /运行时|Runtime/i.test(el.textContent || '') && !/扩展|Extension/i.test(el.textContent || ''));
				if (!tab) return false;
				tab.click();
				return true;
			})()`);
			assert(openedRuntimeTab, '扩展窗口找不到运行时页签');
			const runtimeRow = await cdp.waitFor(
				`[...document.querySelectorAll('.runtime-command-row')].some((el) => (el.textContent || '').includes('demo.hello.runtime-info'))`,
				{ timeoutMs: 15000 }
			);
			assert(runtimeRow, '运行时页没有列出 demo.hello.runtime-info');
			await cdp.evaluate(`(() => {
				const row = [...document.querySelectorAll('.runtime-command-row')].find((el) => (el.textContent || '').includes('demo.hello.runtime-info'));
				row.querySelector('button').click();
				return true;
			})()`);
			const runtimeOutput = await cdp.waitFor(
				`(() => { const pre = document.querySelector('.runtime-command-output'); return !!(pre && (pre.textContent || '').includes('"source": "runtime"')); })()`,
				{ timeoutMs: 15000 }
			);
			assert(runtimeOutput, '运行时命令执行后没有输出');
			await cdp.evaluate(`window.Window.close('extensions'); true`);
			return `installed badge=${badge}, message=${rendered}, runtime=ok`;
		});

		/**
		 * 懒挂载窗口：首次打开时控件 API 才接线，这是本仓 2026-10 反复出事的点。
		 * 断言「窗口开了 + 控件真的挂上了」——只断言 `.open` 类名会被空壳骗过。
		 *
		 * 后三个（variableGetter / variableGetter2 / if-condition）是**元素契约最密集**的窗口：
		 * 一批 setup 函数全靠 `composables/*` 里的注册表寻址把 40+ 个控件配起来。元素契约的
		 * 分批迁移（见 CONTRIBUTING「迁移台账的批次推进」）必须在这几个窗口上有真机兜底，
		 * 否则「注册表依赖删掉了」只能靠肉眼确认。
		 */
		const TOOL_WINDOWS = [
			{ id: 'command', minControls: 1 },
			{ id: 'attribute', minControls: 1 },
			{ id: 'variableGetter', minControls: 2 },
			{ id: 'variableGetter2', minControls: 2 },
			{ id: 'if-condition', minControls: 10 },
			{ id: 'setNumber-operand', minControls: 5 },
			{ id: 'exportLanguage', minControls: 2, minNodes: 8 },
			{ id: 'scene-shift', minControls: 2, minNodes: 8 },
			{ id: 'lightGetter', minControls: 2, minNodes: 8 },
			{ id: 'objectGetter', minControls: 2, minNodes: 8 }
		];

		await step('懒挂载工具窗口首次打开（command / attribute / 变量取值 / 条件）', async () => {
			const opened = [];
			for (const { id, minControls, minNodes = 20 } of TOOL_WINDOWS) {
				await cdp.evaluate(`window.Window.open(${JSON.stringify(id)}); true`);
				const appeared = await cdp.waitFor(
					`[...document.querySelectorAll('.window-frame.open')].map((frame) => frame.id).includes(${JSON.stringify(id)})`,
					{ timeoutMs: 20000 }
				);
				assert(appeared, `窗口 ${id} 打开后没有出现 .window-frame.open`);

				const probe = await cdp.evaluate(`(() => {
					const frame = [...document.querySelectorAll('.window-frame.open')].find(
						(el) => el.id === ${JSON.stringify(id)}
					);
					if (!frame) return null;
					return {
						title: (frame.querySelector('.title-bar')?.textContent ?? '').trim(),
						controls: frame.querySelectorAll('${CONTROL_CLASSES}').length,
						nodes: frame.querySelectorAll('*').length
					};
				})()`);
				assert(probe, `窗口 ${id} 的 DOM 消失了`);
				assert(
					probe.nodes >= minNodes,
					`窗口 ${id} 只挂了个空壳（${probe.nodes} 个节点 < ${minNodes}）`
				);
				assert(
					probe.controls >= minControls,
					`窗口 ${id} 挂载后接线的控件只有 ${probe.controls} 个（期望 ≥ ${minControls}）：疑似懒挂载竞态，见 CONTRIBUTING 检查清单第 2 条`
				);
				opened.push(`${id}(${probe.controls} 控件)`);

				await cdp.evaluate(`window.Window.close(${JSON.stringify(id)}); true`);
			}
			return opened.join(' + ');
		});

		/**
		 * 元素契约窗口的「读回」断言：只断言控件存在还不够 —— 那批 setup 函数真正的价值在
		 * `enableHiddenMode().relate(...)` / `loadItems` / 控件 write→form 的接线。
		 * 走一遍 `setForm → getForm` 往返，才算证明接线还在（元素契约分批时这条最先断）。
		 *
		 * 驱动通道是**窗口契约桥**（`window.__YAMI_BRIDGES__`，仅 debug 模式登记），
		 * 而不是窗口根元素上挂的方法 —— 元素契约收尾正在把后者拆掉。
		 * 每迁一个窗口就往这张表里加一行，往返断言随之覆盖它。
		 */
		const BRIDGE_ROUNDTRIPS = [
			{
				id: 'if-condition',
				patch: `{ type: 'actor', commonActor: { type: 'trigger' }, actorOperation: 'present-active' }`,
				check: (result) =>
					result?.type === 'actor' && result?.actorOperation === 'present-active',
				read: `{ type: form?.type, actorOperation: form?.actorOperation }`,
				label: 'type=actor / actorOperation=present-active'
			},
			{
				id: 'setNumber-operand',
				patch: `{ operation: 'add', operandType: 'constant', constantValue: 42 }`,
				check: (result) =>
					result?.operation === 'add' &&
					result?.operandType === 'constant' &&
					result?.constantValue === 42,
				read: `{ operation: form?.operation, operandType: form?.operandType, constantValue: form?.constantValue }`,
				label: 'operation=add / constantValue=42'
			},
			{
				id: 'exportLanguage',
				patch: `{ first: 'zh-CN', second: '' }`,
				check: (result) => result?.first === 'zh-CN' && result?.second === '',
				read: `{ first: form?.first, second: form?.second }`,
				label: 'first=zh-CN'
			},
			{
				id: 'lightGetter',
				patch: `{ type: 'by-id', presetId: 'p1' }`,
				check: (result) => result?.type === 'by-id' && result?.presetId === 'p1',
				read: `{ type: form?.type, presetId: form?.presetId }`,
				label: 'type=by-id / presetId=p1'
			},
			{
				id: 'objectGetter',
				patch: `{ type: 'variable', presetId: '' }`,
				check: (result) => result?.type === 'variable',
				read: `{ type: form?.type, presetId: form?.presetId }`,
				label: 'type=variable'
			},
			{
				id: 'scene-shift',
				patch: `{ x: 120, y: -40 }`,
				check: (result) => result?.x === 120 && result?.y === -40,
				read: `{ x: form?.x, y: form?.y }`,
				label: 'x=120 / y=-40'
			}
		];

		await step('元素契约窗口往返（setForm → getForm）', async () => {
			const covered = [];
			for (const { id, patch, check, read, label } of BRIDGE_ROUNDTRIPS) {
				await cdp.evaluate(`window.Window.open(${JSON.stringify(id)}); true`);
				const ready = await cdp.waitFor(
					`(() => { const api = window.__YAMI_BRIDGES__?.[${JSON.stringify(id)}]; return !!(api && typeof api.setForm === 'function' && typeof api.getForm === 'function'); })()`,
					{ timeoutMs: 20000 }
				);
				assert(ready, `窗口 ${id} 没有登记契约桥（debug 通道未开启或组件未 provide）`);

				const result = await cdp.evaluate(`(() => {
					const api = window.__YAMI_BRIDGES__[${JSON.stringify(id)}];
					api.setForm(${patch});
					const form = api.getForm();
					return ${read};
				})()`);
				assert(
					check(result),
					`${id} 的 setForm → getForm 往返值不对：${JSON.stringify(result)}`
				);
				await cdp.evaluate(`window.Window.close(${JSON.stringify(id)}); true`);
				covered.push(`${id}(${label})`);
			}
			return covered.join(' + ');
		});

		await step('设置窗口选项加载', async () => {
			await cdp.evaluate(`window.Window.open('setting'); true`);
			await sleep(1000);
			const open = await cdp.evaluate(
				`!!document.querySelector('#setting.window-frame.open')`
			);
			assert(open, '设置窗口没有打开');
			const switched = await cdp.evaluate(`(() => {
				const items = [...document.querySelectorAll('#setting-nav button')];
				const target = document.querySelector('#setting-nav button[data-section="other"]');
				if (items.length < 8 || !target) return false;
				target.click();
				return true;
			})()`);
			assert(switched, '设置左侧导航项不足');
			await sleep(100);
			const paneVisible = await cdp.evaluate(`(() => {
				const pane = document.querySelector('#setting-pane-other');
				const server = document.querySelector('#setting-pane-server');
				return !!pane && getComputedStyle(pane).display !== 'none'
					&& !!server && getComputedStyle(server).display === 'none';
			})()`);
			assert(paneVisible, '设置左侧导航没有切换右侧面板');
			const indexReady = await cdp.evaluate(`(() => {
				const target = document.querySelector('#setting-nav button[data-section="ai"]');
				if (!target) return false;
				target.click();
				return true;
			})()`);
			assert(indexReady, '设置左侧导航没有 AI 分区');
			const indexStatus = await cdp.waitFor(
				`(() => {
					const status = document.querySelector('#setting-ai-resourceIndex-status');
					const button = document.querySelector('#setting-ai-resourceIndex-build');
					if (!status || !button) return '';
					const text = status.textContent?.trim() ?? '';
					return text && !text.includes('尚未') ? text : '';
				})()`,
				{ timeoutMs: 15000 }
			);
			assert(indexStatus, '设置窗口没有显示资源索引状态');
			await cdp.evaluate(`window.Window.close('setting'); true`);
			await sleep(200);
			return `opened, nav=${await cdp.evaluate(
				`document.querySelectorAll('#setting-nav button').length`
			)}, index=${indexStatus}`;
		});

		await step('运行期无缺失文案 key', async () => {
			// 动态拼接的 key（`t('components.' + x)`）静态门禁看不见，只能靠运行期观测：
			// 见 packages/editor/src/i18n/missing-keys.ts（只记 components./properties.）。
			const raw = await cdp.evaluate(`JSON.stringify(window.__I18N_MISSING__ ?? [])`);
			const keys = JSON.parse(raw ?? '[]');
			assert(
				keys.length === 0,
				`运行期出现 ${keys.length} 个缺失 key（界面会直接显示 key）：\n    ${keys
					.slice(0, 8)
					.join('\n    ')}`
			);
			return '0 条';
		});

		await step('启动时间线有界', async () => {
			const marks = await cdp.evaluate(
				`JSON.stringify((window.__BOOT_MARKS__ ?? []).map((mark) => ({ name: mark.name, ms: Math.round(mark.ms) })))`
			);
			const parsed = JSON.parse(marks ?? '[]');
			assert(parsed.length > 0, '页面里没有 __BOOT_MARKS__ 打点');
			const homeVisible = parsed.find((mark) => mark.name === 'home-visible');
			assert(homeVisible, '启动时间线缺 home-visible');
			assert(
				homeVisible.ms < BOOT_CEILING_MS,
				`home-visible 用了 ${homeVisible.ms}ms，超过挂死阈值 ${BOOT_CEILING_MS}ms`
			);
			const budget = await compareBootBudget(parsed, homeVisible.ms);
			return budget ?? `home-visible=${homeVisible.ms}ms`;
		});

		await step('页面无未捕获异常', async () => {
			// 给异步副作用一点时间落地（工程打开后的懒加载）
			await sleep(1200);

			// 口径区分「真没接住」和「应用自己 try/catch 之后打的一行日志」：
			// `[window] activate Title.pointermove error: TypeError …` 属于后者 —— 激活路径
			// 对每个 legacy 成员都包了 try/catch 并 console.error（window-object.ts），
			// 界面继续工作。早期把 console.error 里所有 TypeError 都判红，导致这条门禁
			// 在「连开 5 个窗口」的路径上稳定假红（2026-10-30 实测）。
			const uncaught = cdp.exceptions;
			const fatalLog =
				/\[Unhandled Rejection\]|Uncaught |Uncaught\(|\[Vue warn\]: Unhandled error/;
			const bad = cdp.consoleErrors.filter((line) => fatalLog.test(line));
			const forwarded = (editor?.text() ?? '')
				.split('\n')
				.filter((line) => line.startsWith('[renderer:error]') && fatalLog.test(line));
			const all = [...uncaught, ...bad, ...forwarded];
			assert(
				all.length === 0,
				`捕获到 ${all.length} 条未捕获异常：\n    ${all.slice(0, 5).join('\n    ')}`
			);
			return `0 条（已忽略 ${cdp.consoleErrors.length} 条应用自记录日志）`;
		});
	} finally {
		clearTimeout(hardTimeout);

		if (failed) {
			await captureArtifacts(cdp, editor, workspace).catch(() => undefined);
		}
		cdp?.close();
		await editor?.stop();
		await workspace.cleanup();
	}

	const ok = results.every((entry) => entry.ok);
	const summary = {
		ok,
		selftest: options.selftest,
		platform: process.platform,
		durationMs: Date.now() - startedAt,
		steps: results
	};
	await fs.writeFile(
		path.join(ARTIFACT_DIR, 'e2e-report.json'),
		JSON.stringify(summary, null, 2)
	);

	log('');
	if (options.selftest) {
		// 反例模式：工程数据被删 ⇒ 必须红。红了才算自测通过；绿了说明这条门禁是瞎的。
		const failedSteps = results.filter((entry) => !entry.ok);
		const reachedOpen = failedSteps.some((entry) => entry.name.startsWith('打开工程'));
		log(
			ok
				? '✗ 自测失败：反例工程照样"通过"了 —— 这条门禁抓不住打不开的工程'
				: `✓ 自测通过：反例工程已变红（首个失败步骤：${failedSteps[0]?.name}）`
		);
		if (!reachedOpen && !ok) {
			log('  · 注意：红点没有落在「打开工程」这一步，反例可能被更早的步骤拦下了');
		}
		process.exit(ok ? 1 : 0);
	}

	log(`结果：${ok ? '通过' : '失败'}（${(summary.durationMs / 1000).toFixed(1)}s）`);
	if (options.keep) log(`临时工作区已保留：${workspace.root}`);
	process.exit(ok ? 0 : 1);
}

/**
 * 启动时间线 vs 基线：只拦「数量级退化」，不拦机器差异。
 *
 * 为什么不卡绝对值：同一份代码在不同机器上差 3-5 倍是常态（本机 1.8s、另一台 4.1s）。
 * 所以默认放行到 ×4，只有出现「同步阻塞、重复初始化、丢懒加载」这类整数量级退化才会红。
 * 基线本身由 `--write-boot-baseline` 在**参照机**上生成，注释里写明机型；换机型就重写一次。
 */
async function compareBootBudget(marks, homeVisibleMs) {
	const baselinePath = path.join(REPO_ROOT, 'scripts/e2e/boot-baseline.json');
	if (options.writeBootBaseline) {
		const payload = {
			note: '参照机实测值（ms），由 pnpm e2e --write-boot-baseline 生成；换机型请重写',
			platform: process.platform,
			generatedAt: new Date().toISOString(),
			factor: options.budgetFactor,
			marks
		};
		await fs.writeFile(baselinePath, `${JSON.stringify(payload, null, '\t')}\n`);
		return `启动基线已写入（home-visible=${homeVisibleMs}ms）`;
	}

	let baseline;
	try {
		baseline = JSON.parse(await fs.readFile(baselinePath, 'utf8'));
	} catch {
		return `home-visible=${homeVisibleMs}ms（无启动基线，跳过预算比对）`;
	}

	const reference = baseline.marks?.find((mark) => mark.name === 'home-visible');
	if (!reference || !reference.ms)
		return `home-visible=${homeVisibleMs}ms（基线缺 home-visible）`;

	const factor = options.budgetFactor ?? baseline.factor ?? 4;
	const ratio = homeVisibleMs / reference.ms;
	assert(
		ratio <= factor,
		`home-visible ${homeVisibleMs}ms 是基线 ${reference.ms}ms 的 ${ratio.toFixed(1)} 倍（预算 ×${factor}）——` +
			'疑似同步阻塞 / 重复初始化 / 懒加载失效'
	);
	return `home-visible=${homeVisibleMs}ms（基线 ${reference.ms}ms，×${ratio.toFixed(1)}）`;
}

/** 失败现场：截图 + 主进程日志尾部，放到 .artifacts 供 CI 上传。 */
async function captureArtifacts(cdp, editor, workspace) {
	if (cdp) {
		try {
			const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
			await fs.writeFile(
				path.join(ARTIFACT_DIR, 'failure.png'),
				Buffer.from(shot.data, 'base64')
			);
		} catch {
			/* 截图失败不影响结论 */
		}
		const html = await cdp
			.evaluate(`document.body ? document.body.innerHTML.slice(0, 200000) : ''`)
			.catch(() => '');
		await fs.writeFile(path.join(ARTIFACT_DIR, 'failure.html'), html ?? '');
	}
	if (editor) {
		await fs.writeFile(path.join(ARTIFACT_DIR, 'main-process.log'), editor.text());
	}
	const config = path.join(workspace.home, '.openyami', 'config.json');
	await fs.copyFile(config, path.join(ARTIFACT_DIR, 'config.json')).catch(() => undefined);
}

main().catch(async (error) => {
	console.error('E2E 异常退出：', error);
	process.exit(1);
});
