#!/usr/bin/env node
/* eslint-disable no-console -- CLI 输出提示 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(CLI_DIR, '../../..');
const PLUGIN_CLI_BIN = path.join(REPO_ROOT, 'packages/plugin-cli/bin/yami-plugin.mjs');
const PLUGIN_CLI_PRESET = path.join(REPO_ROOT, 'packages/plugin-cli/src/preset.mjs');

function parseArgs(argv) {
	const options = { id: '', name: '', dir: '', author: '', yes: false, help: false };
	for (let index = 0; index < argv.length; index++) {
		const arg = argv[index];
		if (arg === '--help' || arg === '-h') options.help = true;
		else if (arg === '--yes' || arg === '-y') options.yes = true;
		else if (arg === '--id') options.id = argv[++index] ?? '';
		else if (arg.startsWith('--id=')) options.id = arg.slice('--id='.length);
		else if (arg === '--name') options.name = argv[++index] ?? '';
		else if (arg.startsWith('--name=')) options.name = arg.slice('--name='.length);
		else if (arg === '--dir' || arg === '-d') options.dir = argv[++index] ?? '';
		else if (arg.startsWith('--dir=')) options.dir = arg.slice('--dir='.length);
		else if (arg === '--author') options.author = argv[++index] ?? '';
		else if (arg.startsWith('--author=')) options.author = arg.slice('--author='.length);
	}
	return options;
}

function isInsideRepo(directory) {
	const relative = path.relative(REPO_ROOT, directory);
	return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function toPosix(value) {
	return value.replace(/\\/g, '/');
}

function pluginTemplate(context) {
	const { id, name, author, directory } = context;
	const insideRepo = isInsideRepo(directory);
	const cliInvocation = insideRepo
		? `node ${JSON.stringify(toPosix(path.relative(directory, PLUGIN_CLI_BIN)))}`
		: 'yami-plugin';
	const presetImport = insideRepo
		? toPosix(path.relative(directory, PLUGIN_CLI_PRESET))
		: '@yami/plugin-cli';
	const presetSpecifier = insideRepo
		? presetImport.startsWith('.')
			? presetImport
			: `./${presetImport}`
		: '@yami/plugin-cli';
	const slug = id.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
	const manifest = {
		manifestVersion: 1,
		id,
		displayName: name,
		description: `${name} plugin scaffolded by create-yami-plugin`,
		author,
		version: '0.1.0',
		engines: { editor: '^1.0.0', core: '^1.0.0', pluginApi: '^1.0.0' },
		permissions: ['project:read'],
		activationEvents: [`onView:${id}.panel`, `onCommand:${id}.hello`],
		devEntry: './src/index.ts',
		entries: { editor: './dist/editor.js' },
		contributes: {
			commands: [{ id: `${id}.hello`, title: `${name}: Say Hello` }],
			views: [
				{
					id: `${id}.panel`,
					title: 'Hello Panel',
					location: 'panel',
					description: 'Scaffolded plugin view'
				}
			],
			settings: [
				{
					id,
					title: `${name} Settings`,
					schema: {
						type: 'object',
						properties: {
							greeting: {
								type: 'string',
								title: 'Greeting',
								default: 'Hello',
								placeholder: 'Hello'
							}
						}
					}
				}
			]
		}
	};
	const packageJson = {
		name: `yami-plugin-${slug}`,
		version: '0.1.0',
		private: true,
		description: `${name} — Yami editor plugin`,
		type: 'module',
		scripts: {
			dev: `${cliInvocation} dev`,
			build: `${cliInvocation} build`,
			verify: `${cliInvocation} verify`,
			pack: `${cliInvocation} pack`
		},
		yami: { plugin: manifest }
	};
	const tsconfig = {
		compilerOptions: {
			target: 'ES2022',
			module: 'ESNext',
			moduleResolution: 'bundler',
			lib: ['ES2022', 'DOM', 'DOM.Iterable'],
			strict: true,
			noEmit: true,
			skipLibCheck: true,
			isolatedModules: true,
			useDefineForClassFields: true,
			types: [],
			paths: insideRepo
				? {
						'@yami/plugin-sdk': [
							toPosix(
								path.relative(
									directory,
									path.join(REPO_ROOT, 'packages/plugin-sdk/src/index.ts')
								)
							)
						],
						'@yami/plugin-sdk/vue': [
							toPosix(
								path.relative(
									directory,
									path.join(REPO_ROOT, 'packages/plugin-sdk/src/vue.ts')
								)
							)
						],
						vue: [
							toPosix(
								path.relative(
									directory,
									path.join(REPO_ROOT, 'packages/editor/node_modules/vue')
								)
							)
						],
						vite: [
							toPosix(
								path.relative(
									directory,
									path.join(
										REPO_ROOT,
										'packages/editor/node_modules/vite/dist/node/index.d.ts'
									)
								)
							)
						],
						'@vitejs/plugin-vue': [
							toPosix(
								path.relative(
									directory,
									path.join(
										REPO_ROOT,
										'packages/editor/node_modules/@vitejs/plugin-vue/dist/index.d.mts'
									)
								)
							)
						]
					}
				: {}
		},
		include: ['src/**/*.ts', 'src/**/*.vue', 'vite.config.ts']
	};
	const viteConfig = `import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { yamiPlugin } from '${presetSpecifier}';

export default defineConfig({
	plugins: [vue(), yamiPlugin()]
});
`;
	const index = `import { definePlugin } from '@yami/plugin-sdk';

export default definePlugin({
	activate(ctx) {
		ctx.commands.register({
			id: '${id}.hello',
			title: '${name}: Say Hello',
			run: () => {
				const settings = ctx.settings.get<{ greeting?: string }>('${id}');
				return \`\${settings.greeting ?? 'Hello'} from ${name}\`;
			}
		});
		ctx.views.register({
			id: '${id}.panel',
			title: 'Hello Panel',
			component: () => import('./HelloPanel.vue')
		});
	},
	deactivate() {}
});
`;
	const panel = `<template>
	<div class="hello-panel">
		<h2>{{ title }}</h2>
		<p>${name}</p>
		<button type="button" @click="count += 1">clicked {{ count }}</button>
	</div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

const title = ref('${name} Plugin');
const count = ref(0);
</script>

<style scoped>
.hello-panel {
	padding: 16px;
	color: #ddd;
}
</style>
`;
	const envDts = `declare module '*.vue' {
	import type { DefineComponent } from 'vue';

	const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
	export default component;
}
`;
	const readme = `# ${name}

由 \`create-yami-plugin\` 生成的 Yami 编辑器扩展插件。

## 开发

\`\`\`shell
${packageJson.scripts.dev}
\`\`\`

在编辑器「窗口 → 扩展」中打开视图或执行命令；修改源码触发热更新。

## 构建、校验与打包

\`\`\`shell
${packageJson.scripts.build}
${packageJson.scripts.verify}
${packageJson.scripts.pack}
\`\`\`

打包产物为 \`packages/${id}-0.1.0.yami-plugin\`，可在编辑器「窗口 → 扩展 → 安装插件包…」中安装。
`;
	return {
		files: {
			'package.json': `${JSON.stringify(packageJson, null, '\t')}\n`,
			'tsconfig.json': `${JSON.stringify(tsconfig, null, '\t')}\n`,
			'vite.config.ts': viteConfig,
			'src/index.ts': index,
			'src/HelloPanel.vue': panel,
			'src/env.d.ts': envDts,
			'README.md': readme,
			'.gitignore': 'node_modules/\ndist/\npackages/\n'
		}
	};
}

async function ask(question, fallback, rl) {
	if (rl === null) return fallback;
	const answer = (await rl.question(question)).trim();
	return answer || fallback;
}

async function main() {
	const options = parseArgs(process.argv.slice(2));
	if (options.help) {
		console.log(
			'用法: create-yami-plugin [--id <plugin.id>] [--name <显示名>] [--dir <目录>] [--author <作者>] [--yes]'
		);
		return;
	}
	const interactive = !options.yes && Boolean(process.stdin.isTTY);
	const rl = interactive ? readline.createInterface({ input, output }) : null;
	try {
		const id = options.id || (await ask('插件 id（如 acme.hello）: ', '', rl));
		if (!/^[a-z0-9][a-z0-9._-]*$/.test(id)) {
			throw new Error('插件 id 必须是小写字母/数字/点/下划线/短横线组成的非空字符串');
		}
		const name = options.name || (await ask(`显示名称（默认 ${id}）: `, id, rl));
		const directoryInput =
			options.dir || (await ask(`目标目录（默认 examples/${id}）: `, `examples/${id}`, rl));
		const author = options.author || (await ask('作者（可留空）: ', '', rl));
		const directory = path.resolve(process.cwd(), directoryInput);
		if (fs.existsSync(directory) && fs.readdirSync(directory).length > 0) {
			throw new Error(`目标目录不为空: ${directory}`);
		}
		const template = pluginTemplate({ id, name, author, directory });
		for (const [relative, content] of Object.entries(template.files)) {
			const target = path.join(directory, relative);
			fs.mkdirSync(path.dirname(target), { recursive: true });
			fs.writeFileSync(target, content, 'utf8');
		}
		console.log(`[create-yami-plugin] 已创建 ${id} → ${directory}`);
		console.log(
			`下一步：cd ${toPosix(path.relative(process.cwd(), directory) || '.')} && pnpm build`
		);
	} finally {
		rl?.close();
	}
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
