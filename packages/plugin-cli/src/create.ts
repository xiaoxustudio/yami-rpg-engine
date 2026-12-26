/* eslint-disable no-console -- CLI 输出提示 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { Command } from 'commander';
import prompts from 'prompts';
import pc from 'picocolors';

type TemplateName = 'vue' | 'minimal' | 'runtime' | 'command' | 'script';
type PluginKind = 'editor' | 'runtime' | 'command' | 'script';
type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';

interface CliOptions {
	id?: string;
	name?: string;
	author?: string;
	description?: string;
	dir?: string;
	template?: TemplateName;
	kind?: PluginKind;
	templateId?: string;
	packageManager?: PackageManager;
	force?: boolean;
	install?: boolean;
	git?: boolean;
	yes?: boolean;
}

interface AskOptions extends CliOptions {
	target?: string;
}

interface AskAnswers {
	id?: string;
	name?: string;
	author?: string;
	description?: string;
	template?: TemplateName;
	kind?: PluginKind;
	templateId?: string;
	install?: boolean;
	git?: boolean;
	target?: string;
}

interface ProjectAnswers {
	id: string;
	name: string;
	author: string;
	description: string;
	template: TemplateName;
	kind: PluginKind;
	templateId: string;
	install: boolean;
	git: boolean;
	target: string;
}

interface TemplateSpecifiers {
	vite: string;
	pluginVue: string;
	pluginCli: string;
	pluginSdk?: string;
}

interface PackageManagerCommands {
	installArgs: string[];
	runPrefix: string;
	installCommand: string;
}

interface CommandResult {
	ok: boolean;
	error: string;
}

interface PackageJsonShape {
	version?: unknown;
	devDependencies: Record<string, string>;
	[key: string]: unknown;
}

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const CLI_ROOT = path.resolve(CLI_DIR, '..');
const PACKAGES_DIR = path.resolve(CLI_ROOT, '..');
const REPO_ROOT = path.resolve(PACKAGES_DIR, '..');
const TEMPLATE_ROOT = path.join(CLI_ROOT, 'template');
const TEMPLATES: TemplateName[] = ['vue', 'minimal', 'runtime', 'command', 'script'];
const KINDS: PluginKind[] = ['editor', 'runtime', 'command', 'script'];
const TEMPLATE_KINDS: Record<TemplateName, PluginKind> = {
	vue: 'editor',
	minimal: 'editor',
	runtime: 'runtime',
	command: 'command',
	script: 'script'
};
const PACKAGE_MANAGERS: PackageManager[] = ['pnpm', 'npm', 'yarn', 'bun'];
const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9._-]*$/;

const templateForKind = (kind: PluginKind): TemplateName => (kind === 'editor' ? 'vue' : kind);

const toPosix = (value: string): string => value.replace(/\\/g, '/');

const isInsideRepo = (directory: string): boolean => {
	const relative = path.relative(REPO_ROOT, path.resolve(directory));
	return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
};

const relativeSpecifier = (fromDirectory: string, target: string): string => {
	const relative = toPosix(path.relative(fromDirectory, target));
	if (relative.startsWith('.')) return relative;
	return `./${relative}`;
};

const validatePluginId = (value: unknown): value is string =>
	typeof value === 'string' &&
	value.length > 0 &&
	value.length <= 100 &&
	PLUGIN_ID_RE.test(value);

const pluginIdFromTarget = (target: string): string => {
	const base = path.basename(path.resolve(target)).toLowerCase();
	const normalized = base.replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '');
	return validatePluginId(normalized) ? normalized : 'my-plugin';
};

const slugFromId = (id: string): string =>
	id.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'plugin';

const runCommand = (command: string, args: string[], cwd: string): CommandResult => {
	const result = spawnSync(command, args, {
		cwd,
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});
	if (result.error) return { ok: false, error: result.error.message };
	return { ok: result.status === 0, error: result.status === 0 ? '' : `exit ${result.status}` };
};

const gitUserName = (): string => {
	const result = spawnSync('git', ['config', '--get', 'user.name'], { encoding: 'utf8' });
	return result.status === 0 ? result.stdout.trim() : '';
};

const detectPackageManager = (startDirectory: string): PackageManager => {
	const agent = process.env.npm_config_user_agent?.split('/')[0];
	if (agent && PACKAGE_MANAGERS.includes(agent as PackageManager)) return agent as PackageManager;
	let current = path.resolve(startDirectory);
	for (;;) {
		const lockfile = (
			[
				['pnpm-lock.yaml', 'pnpm'],
				['yarn.lock', 'yarn'],
				['bun.lock', 'bun'],
				['bun.lockb', 'bun'],
				['package-lock.json', 'npm']
			] as Array<[string, PackageManager]>
		).find(([name]) => fs.existsSync(path.join(current, name)));
		if (lockfile) return lockfile[1];
		const packageJson = path.join(current, 'package.json');
		if (fs.existsSync(packageJson)) {
			try {
				const declared = (
					JSON.parse(fs.readFileSync(packageJson, 'utf8')) as { packageManager?: unknown }
				).packageManager;
				if (typeof declared === 'string') {
					const name = declared.split('@')[0];
					if (PACKAGE_MANAGERS.includes(name as PackageManager)) {
						return name as PackageManager;
					}
				}
			} catch {
				return 'npm';
			}
		}
		const parent = path.dirname(current);
		if (parent === current) break;
		current = parent;
	}
	return 'npm';
};

const packageManagerCommands = (packageManager: PackageManager): PackageManagerCommands => {
	const installArgs = packageManager === 'yarn' ? [] : ['install'];
	const runPrefix = `${packageManager} run`;
	const installCommand = `${packageManager === 'yarn' ? 'yarn' : `${packageManager} install`}`;
	return { installArgs, runPrefix, installCommand };
};

const isPluginWorkspaceTarget = (directory: string): boolean => {
	if (!isInsideRepo(directory)) return false;
	const relative = toPosix(path.relative(REPO_ROOT, path.resolve(directory)));
	return relative === 'plugins' || relative.startsWith('plugins/');
};

const templateSpecifiers = (directory: string): TemplateSpecifiers => {
	if (!isInsideRepo(directory)) {
		return {
			vite: 'vite',
			pluginVue: '@vitejs/plugin-vue',
			pluginCli: '@open-yami/plugin-cli'
		};
	}
	if (isPluginWorkspaceTarget(directory)) {
		return {
			vite: 'vite',
			pluginVue: '@vitejs/plugin-vue',
			pluginCli: '@open-yami/plugin-cli'
		};
	}
	return {
		vite: relativeSpecifier(
			directory,
			path.join(PACKAGES_DIR, 'editor/node_modules/vite/dist/node/index.js')
		),
		pluginVue: relativeSpecifier(
			directory,
			path.join(PACKAGES_DIR, 'editor/node_modules/@vitejs/plugin-vue/dist/index.mjs')
		),
		pluginCli: relativeSpecifier(
			directory,
			path.join(PACKAGES_DIR, 'plugin-cli/dist/preset.js')
		)
	};
};

const devDependencies = (directory: string, template: TemplateName): Record<string, string> => {
	const insideRepo = isInsideRepo(directory);
	const workspaceTarget = isPluginWorkspaceTarget(directory);
	const dependencies: Record<string, string> = {
		'@open-yami/plugin-cli': workspaceTarget
			? 'workspace:*'
			: insideRepo
				? `file:${toPosix(path.relative(directory, path.join(PACKAGES_DIR, 'plugin-cli')))}`
				: '^1.0.0',
		'@open-yami/plugin-sdk': workspaceTarget
			? 'workspace:*'
			: insideRepo
				? `file:${toPosix(path.relative(directory, path.join(PACKAGES_DIR, 'plugin-sdk')))}`
				: '^1.0.0',
		typescript: workspaceTarget ? 'catalog:' : '^6.0.3',
		vite: '^8.1.5'
	};
	if (template === 'vue') {
		dependencies.vue = '^3.6.0-rc.19';
		dependencies['@vitejs/plugin-vue'] = '^6.0.8';
	}
	return dependencies;
};

const replacePlaceholders = (
	content: string,
	context: Record<string, string>,
	json = false
): string => {
	let result = content;
	for (const [name, value] of Object.entries(context)) {
		const replacement = json ? JSON.stringify(value).slice(1, -1) : value;
		result = result.replaceAll(`__${name}__`, replacement);
	}
	return result;
};

const readTemplateFiles = (directory: string, prefix = ''): string[] => {
	const files: string[] = [];
	for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
		const absolute = path.join(directory, entry.name);
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (entry.isDirectory()) files.push(...readTemplateFiles(absolute, relative));
		else if (entry.isFile()) files.push(relative);
	}
	return files;
};

const writeProject = (
	directory: string,
	template: TemplateName,
	context: Record<string, string>
): void => {
	const templateDirectory = path.join(TEMPLATE_ROOT, template);
	const files = readTemplateFiles(templateDirectory);
	for (const relative of files) {
		const source = path.join(templateDirectory, ...relative.split('/'));
		const destinationRelative = (relative === 'gitignore' ? '.gitignore' : relative)
			.replaceAll('__PLUGIN_SLUG__', context.PLUGIN_SLUG ?? '')
			.replaceAll('__PLUGIN_ID__', context.PLUGIN_ID ?? '');
		const destination = path.join(directory, ...destinationRelative.split('/'));
		let content = fs.readFileSync(source, 'utf8');
		if (relative === 'package.json') {
			content = replacePlaceholders(content, context, true);
			const packageJson = JSON.parse(content) as PackageJsonShape;
			packageJson.devDependencies = devDependencies(directory, template);
			content = `${JSON.stringify(packageJson, null, '\t')}\n`;
		} else {
			content = replacePlaceholders(content, context);
		}
		fs.mkdirSync(path.dirname(destination), { recursive: true });
		fs.writeFileSync(destination, content, 'utf8');
	}
};

const ensureEmptyOrForce = async (
	directory: string,
	force: boolean | undefined,
	interactive: boolean
): Promise<boolean> => {
	if (!fs.existsSync(directory)) return true;
	const stat = fs.statSync(directory);
	if (!stat.isDirectory()) throw new Error(`目标路径不是目录: ${directory}`);
	if (fs.readdirSync(directory).length === 0) return true;
	if (force) {
		fs.rmSync(directory, { recursive: true, force: true });
		return true;
	}
	if (!interactive) throw new Error(`目标目录不为空: ${directory}（使用 --force 覆盖）`);
	const answer = (await prompts(
		{
			type: 'confirm',
			name: 'force',
			message: `目标目录 ${pc.cyan(directory)} 不为空，是否清空并继续？`,
			initial: false
		},
		{ onCancel: () => process.exit(1) }
	)) as { force?: boolean };
	if (!answer.force) throw new Error('已取消');
	fs.rmSync(directory, { recursive: true, force: true });
	return true;
};

const askMissing = async (options: AskOptions, interactive: boolean): Promise<ProjectAnswers> => {
	const answers: AskAnswers = {
		id: options.id,
		name: options.name,
		author: options.author,
		description: options.description,
		template: options.template,
		kind: options.kind,
		templateId: options.templateId,
		install: options.install,
		git: options.git,
		target: options.target
	};
	if (!interactive) {
		if (!answers.target && !answers.id) throw new Error('请提供目标目录或 --id');
		if (!answers.id) answers.id = pluginIdFromTarget(answers.target ?? '');
		if (answers.kind && !KINDS.includes(answers.kind)) {
			throw new Error(`未知插件类型: ${answers.kind}（可选: ${KINDS.join(', ')}）`);
		}
		if (answers.template && !TEMPLATES.includes(answers.template)) {
			throw new Error(`未知模板: ${answers.template}（可选: ${TEMPLATES.join(', ')}）`);
		}
		if (!answers.template && answers.kind) answers.template = templateForKind(answers.kind);
		answers.template = answers.template || 'vue';
		if (answers.kind && answers.kind !== TEMPLATE_KINDS[answers.template]) {
			throw new Error(
				`--kind ${answers.kind} 与 --template ${answers.template} 不匹配（该模板类型为 ${TEMPLATE_KINDS[answers.template]}）`
			);
		}
		answers.kind = TEMPLATE_KINDS[answers.template];
		if (!answers.target) {
			const insideRepo = isInsideRepo(process.cwd());
			const root = answers.kind === 'editor' ? 'examples' : 'plugins';
			answers.target = path.join(insideRepo ? root : '.', answers.id);
		}
		if (!validatePluginId(answers.id)) {
			throw new Error('插件 id 必须是小写字母/数字/点/下划线/短横线组成的非空字符串');
		}
		answers.name = answers.name || answers.id;
		answers.description = answers.description || `${answers.name} plugin for Yami RPG Editor`;
		answers.author = answers.author || '';
		answers.templateId =
			answers.templateId || (answers.kind === 'editor' ? '' : 'template-arpg');
		if (answers.kind !== 'editor' && !answers.templateId) {
			throw new Error('非 editor 插件必须通过 --template-id 指定联动模板');
		}
		return {
			id: answers.id,
			name: answers.name,
			author: answers.author,
			description: answers.description,
			template: answers.template,
			kind: answers.kind,
			templateId: answers.templateId,
			install: answers.install === true,
			git: answers.git === true,
			target: answers.target
		};
	}
	const promptOptions = { onCancel: () => process.exit(1) };
	if (!answers.id && answers.target) answers.id = pluginIdFromTarget(answers.target);
	if (!answers.id) {
		const result = (await prompts(
			{
				type: 'text',
				name: 'id',
				message: '插件 id',
				initial: answers.target ? pluginIdFromTarget(answers.target) : '',
				validate: (value: string) => validatePluginId(value) || '必须是合法的插件 id'
			},
			promptOptions
		)) as { id?: string };
		answers.id = result.id;
	}
	if (!answers.target) {
		const insideRepo = isInsideRepo(process.cwd());
		const result = (await prompts(
			{
				type: 'text',
				name: 'target',
				message: '目标目录',
				initial: path.join(insideRepo ? 'examples' : '.', answers.id ?? '')
			},
			promptOptions
		)) as { target?: string };
		answers.target = result.target;
	}
	if (!answers.name) {
		const result = (await prompts(
			{ type: 'text', name: 'name', message: '显示名称', initial: answers.id },
			promptOptions
		)) as { name?: string };
		answers.name = result.name;
	}
	if (!answers.author) {
		const result = (await prompts(
			{
				type: 'text',
				name: 'author',
				message: '作者',
				initial: gitUserName()
			},
			promptOptions
		)) as { author?: string };
		answers.author = result.author;
	}
	if (!answers.description) {
		const result = (await prompts(
			{
				type: 'text',
				name: 'description',
				message: '描述',
				initial: `${answers.name ?? ''} plugin for Yami RPG Editor`
			},
			promptOptions
		)) as { description?: string };
		answers.description = result.description;
	}
	if (!answers.template) {
		if (answers.kind) answers.template = templateForKind(answers.kind);
	}
	if (!answers.template) {
		const result = (await prompts(
			{
				type: 'select',
				name: 'template',
				message: '选择插件模板',
				choices: [
					{ title: 'Editor · Vue 面板', value: 'vue' },
					{ title: 'Editor · Minimal（仅命令）', value: 'minimal' },
					{ title: 'Template · Runtime 插件（联动模板）', value: 'runtime' },
					{ title: 'Template · Command 指令（联动模板）', value: 'command' },
					{ title: 'Template · Script 脚本（联动模板）', value: 'script' }
				],
				initial: 0
			},
			promptOptions
		)) as { template?: TemplateName };
		answers.template = result.template;
	}
	if (!answers.template || !TEMPLATES.includes(answers.template)) {
		throw new Error(`未知模板: ${answers.template}（可选: ${TEMPLATES.join(', ')}）`);
	}
	answers.kind = TEMPLATE_KINDS[answers.template];
	if (answers.kind !== 'editor' && answers.templateId === undefined) {
		const result = (await prompts(
			{
				type: 'text',
				name: 'templateId',
				message: '联动模板标识',
				initial: 'template-arpg'
			},
			promptOptions
		)) as { templateId?: string };
		answers.templateId = result.templateId;
	}
	answers.templateId = answers.templateId || (answers.kind === 'editor' ? '' : 'template-arpg');
	if (!process.argv.includes('--no-install') && answers.install === undefined) {
		const result = (await prompts(
			{ type: 'confirm', name: 'install', message: '现在安装依赖？', initial: true },
			promptOptions
		)) as { install?: boolean };
		answers.install = result.install;
	}
	if (!process.argv.includes('--no-git') && answers.git === undefined) {
		const result = (await prompts(
			{ type: 'confirm', name: 'git', message: '初始化 git 仓库？', initial: true },
			promptOptions
		)) as { git?: boolean };
		answers.git = result.git;
	}
	if (
		!answers.id ||
		!answers.name ||
		answers.author === undefined ||
		!answers.target ||
		!answers.description
	) {
		throw new Error('缺少必要的插件信息');
	}
	return {
		id: answers.id,
		name: answers.name,
		author: answers.author,
		description: answers.description,
		template: answers.template,
		kind: answers.kind,
		templateId: answers.templateId ?? '',
		install: answers.install === true,
		git: answers.git === true,
		target: answers.target
	};
};

const runCreate = async (target: string | undefined, options: CliOptions): Promise<void> => {
	if (target && options.dir && path.resolve(target) !== path.resolve(options.dir)) {
		throw new Error('不能同时指定目标目录参数和 --dir');
	}
	const packageManager = options.packageManager || detectPackageManager(process.cwd());
	if (!PACKAGE_MANAGERS.includes(packageManager)) {
		throw new Error(`未知包管理器: ${packageManager}（可选: ${PACKAGE_MANAGERS.join(', ')}）`);
	}
	if (options.template && !TEMPLATES.includes(options.template)) {
		throw new Error(`未知模板: ${options.template}（可选: ${TEMPLATES.join(', ')}）`);
	}
	if (options.kind && !KINDS.includes(options.kind)) {
		throw new Error(`未知插件类型: ${options.kind}（可选: ${KINDS.join(', ')}）`);
	}
	const interactive = !options.yes && Boolean(process.stdin.isTTY);
	const answers = await askMissing(
		{
			...options,
			target: target || options.dir,
			install: options.install,
			git: options.git
		},
		interactive
	);
	const directory = path.resolve(process.cwd(), answers.target);
	await ensureEmptyOrForce(directory, options.force, interactive);
	const commands = packageManagerCommands(packageManager);
	const specifiers = templateSpecifiers(directory);
	const context = {
		PLUGIN_ID: answers.id,
		PLUGIN_NAME: answers.name,
		PLUGIN_SLUG: slugFromId(answers.id),
		PLUGIN_AUTHOR: answers.author,
		PLUGIN_DESCRIPTION: answers.description,
		PLUGIN_KIND: answers.kind,
		PLUGIN_TEMPLATE_ID: answers.templateId,
		PLUGIN_SCRIPT_ID: randomBytes(8).toString('hex'),
		VITE_IMPORT: specifiers.vite,
		PLUGIN_VUE_IMPORT: specifiers.pluginVue,
		PLUGIN_CLI_IMPORT: specifiers.pluginCli,
		PM_INSTALL: commands.installCommand,
		PM_RUN: commands.runPrefix
	};
	writeProject(directory, answers.template, context);
	console.log(
		`${pc.green('✔')} 已创建 ${pc.cyan(answers.id)} → ${pc.cyan(directory)} (${answers.template})`
	);
	if (answers.install) {
		console.log(pc.dim(`\n正在安装依赖 (${packageManager})...`));
		const result = runCommand(packageManager, commands.installArgs, directory);
		if (!result.ok) {
			console.warn(pc.yellow(`依赖安装失败: ${result.error}`));
			process.exitCode = 1;
		}
	}
	if (answers.git) {
		console.log(pc.dim('\n正在初始化 git 仓库...'));
		const result = runCommand('git', ['init'], directory);
		if (!result.ok) console.warn(pc.yellow(`git 初始化失败: ${result.error}`));
	}
	const relativeDirectory = toPosix(path.relative(process.cwd(), directory) || '.');
	console.log(`\n下一步:\n  ${pc.cyan(`cd ${relativeDirectory}`)}`);
	if (!answers.install) console.log(`  ${pc.cyan(commands.installCommand)}`);
	console.log(`  ${pc.cyan(`${commands.runPrefix} dev`)}`);
	console.log(`  ${pc.cyan(`${commands.runPrefix} build`)}`);
	console.log(`  ${pc.cyan(`${commands.runPrefix} verify`)}`);
	console.log(`  ${pc.cyan(`${commands.runPrefix} pack`)}`);
};

export function registerCreateCommand(program: Command): void {
	program
		.command('create')
		.description('创建 Yami 编辑器扩展插件工程')
		.argument('[target]', '目标目录')
		.option('--id <plugin-id>', '插件 id，例如 acme.hello')
		.option('--name <display-name>', '插件显示名称')
		.option('--author <name>', '作者')
		.option('--description <text>', '插件描述')
		.option('--dir <directory>', '目标目录（与位置参数二选一）')
		.option('--template <name>', `模板: ${TEMPLATES.join(' | ')}`)
		.option('--kind <kind>', `插件类型: ${KINDS.join(' | ')}`)
		.option(
			'--template-id <id>',
			'联动的模板标识（runtime/command/script 插件必填，默认 template-arpg）'
		)
		.option('--package-manager <name>', `包管理器: ${PACKAGE_MANAGERS.join(' | ')}`)
		.option('--force', '目标目录非空时清空并覆盖')
		.option('--install', '安装依赖')
		.option('--no-install', '不安装依赖')
		.option('--git', '初始化 git 仓库')
		.option('--no-git', '不初始化 git 仓库')
		.option('-y, --yes', '使用默认值，不进入交互模式')
		.addHelpText(
			'after',
			`
示例:
  $ ymext create my-plugin
  $ ymext create --id acme.hello --name "Acme Hello" --dir examples/acme-hello --yes
  $ ymext create my-plugin --template minimal --no-install --no-git
  $ ymext create --id template-arpg.damage-number --kind command --template-id template-arpg --dir plugins/damage-number --yes`
		)
		.action(async (target: string | undefined, options: CliOptions) => {
			await runCreate(target, options);
		});
}
