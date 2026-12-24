import { defineConfig, type Plugin, type UserConfig, type ConfigEnv } from 'vite';
import { fileURLToPath } from 'url';
import path, { resolve } from 'path';
import fs from 'fs';
import { hashFile, zipFolder } from '../../scripts/lib/resource-pack.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(ROOT, '../..');
const pkg = JSON.parse(fs.readFileSync(resolve(ROOT, 'package.json'), 'utf8'));

interface RuntimeExtensionsManifest {
	schemaVersion: number;
	template: string;
	plugins: unknown[];
	commands: unknown[];
	scripts: unknown[];
}

function createRuntimeExtensions(templateId: string): RuntimeExtensionsManifest {
	return {
		schemaVersion: 2,
		template: templateId,
		plugins: [],
		commands: [],
		scripts: []
	};
}

function collectTemplatePlugin(
	extensions: RuntimeExtensionsManifest,
	name: string,
	templateId: string,
	lang: string,
	assembleDir: string
): void {
	const pluginDir = resolve(REPO_ROOT, 'plugins', name);
	const manifestPath = resolve(pluginDir, 'package.json');
	if (!fs.existsSync(manifestPath)) {
		throw new Error(`template plugin "${name}" is missing (${manifestPath})`);
	}
	const pluginPkg = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
	const manifest = pluginPkg?.yami?.plugin;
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
			? (manifest.contributes as Record<string, unknown>)
			: {};
	const runtimeScripts: string[] = [];
	for (const [point, key] of [
		['runtime.plugins', 'plugins'],
		['runtime.commands', 'commands'],
		['runtime.scripts', 'scripts']
	] as const) {
		const entries = contributes[point];
		if (!Array.isArray(entries)) continue;
		for (const entry of entries) {
			if (!entry || typeof entry !== 'object') continue;
			extensions[key].push({
				...entry,
				pluginId: manifest.id,
				template: manifest.template
			});
			if (typeof (entry as { script?: unknown }).script === 'string') {
				runtimeScripts.push((entry as { script: string }).script);
			}
		}
	}
	let targetDir = '';
	for (const script of runtimeScripts) {
		targetDir = path.posix.dirname(script);
		const source = resolve(pluginDir, 'runtime', path.basename(script));
		if (!fs.existsSync(source)) {
			throw new Error(`template plugin "${name}" runtime script is missing: ${source}`);
		}
		const destination = resolve(assembleDir, ...script.split('/'));
		fs.mkdirSync(path.dirname(destination), { recursive: true });
		fs.copyFileSync(source, destination);
	}
	const assetsDir = resolve(pluginDir, 'assets');
	if (fs.existsSync(assetsDir) && targetDir) {
		const target = resolve(assembleDir, ...targetDir.split('/'));
		fs.mkdirSync(target, { recursive: true });
		for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
			if (!entry.isFile()) continue;
			fs.copyFileSync(resolve(assetsDir, entry.name), resolve(target, entry.name));
		}
	}
	console.log(`plugin: ${name} -> ${assembleDir} (${lang})`);
}

function copyTemplatePlugins(assembleDir: string, lang: string): void {
	const plugins: string[] = Array.isArray(pkg.yami?.plugins) ? pkg.yami.plugins : [];
	const templateId = typeof pkg.yami?.template === 'string' ? pkg.yami.template : '';
	const extensions = createRuntimeExtensions(templateId);
	for (const name of plugins) {
		collectTemplatePlugin(extensions, name, templateId, lang, assembleDir);
	}
	const dataDir = resolve(assembleDir, 'Data');
	fs.mkdirSync(dataDir, { recursive: true });
	fs.writeFileSync(
		resolve(dataDir, 'runtime-plugins.json'),
		`${JSON.stringify(extensions, null, 2)}\n`
	);
}
const languages = (
	JSON.parse(fs.readFileSync(resolve(ROOT, 'languages.json'), 'utf8')) as {
		languages: Array<{ id: string; resource: string }>;
	}
).languages;

function copyDirRecursive(src: string, dest: string): void {
	if (!fs.existsSync(src)) return;
	fs.mkdirSync(dest, { recursive: true });
	for (const name of fs.readdirSync(src)) {
		const srcPath = resolve(src, name);
		const destPath = resolve(dest, name);
		if (fs.statSync(srcPath).isDirectory()) {
			copyDirRecursive(srcPath, destPath);
		} else {
			fs.copyFileSync(srcPath, destPath);
		}
	}
}

function assembleAndPackPlugin(): Plugin {
	let lang = '';
	return {
		name: 'template-arpg',
		config(_config: UserConfig, env: ConfigEnv) {
			lang = env.mode;
			return {
				build: {
					outDir: resolve(ROOT, 'out'),
					write: false,
					emptyOutDir: false,
					minify: false,
					lib: {
						entry: resolve(ROOT, 'src/main.ts'),
						formats: ['es'],
						fileName: () => 'main.js'
					}
				}
			};
		},
		async closeBundle() {
			const target = languages.find((l) => l.id === lang);
			if (!target) {
				throw new Error(`unknown language mode: ${lang}`);
			}
			const assembleDir = resolve(ROOT, `out/${target.resource}`);
			fs.rmSync(assembleDir, { recursive: true, force: true });
			copyDirRecursive(resolve(ROOT, 'runtime'), assembleDir);
			copyTemplatePlugins(assembleDir, target.id);
			copyDirRecursive(resolve(ROOT, `languages/${target.id}`), assembleDir);
			console.log(`assembled: ${target.resource} -> ${assembleDir}`);

			// YAMI_DEV_ASSEMBLE=1：仅组装（调试用，跳过 zip/哈希，速度快）
			if (process.env.YAMI_DEV_ASSEMBLE === '1') return;

			const zipPath = resolve(ROOT, `build/${target.resource}_pack.zip`);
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
				resolve(ROOT, `build/${target.resource}_pack.json`),
				JSON.stringify(entry, null, 2)
			);
			console.log(`packed: ${target.resource} v${pkg.version}`);
		}
	};
}

export default defineConfig({
	plugins: [assembleAndPackPlugin()]
});
