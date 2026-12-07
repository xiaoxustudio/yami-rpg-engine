import { defineConfig, type Plugin, type UserConfig, type ConfigEnv } from 'vite';
import { fileURLToPath } from 'url';
import { resolve } from 'path';
import fs from 'fs';
import { hashFile, zipFolder } from '../../scripts/lib/resource-pack.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(fs.readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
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
