#!/usr/bin/env node
// 打包本模板：zip template/ → build/<name>_pack.zip + 哈希，输出 build/<name>_pack.json
const fs = require('fs');
const path = require('path');

const pkgRoot = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
const name = manifest.name.replace(/^@[^/]+\//, '');
const sourceDir = path.join(pkgRoot, 'template');
const outDir = path.join(pkgRoot, 'build');
const zipPath = path.join(outDir, `${name}_pack.zip`);

void (async () => {
	const { hashFile, zipFolder } = await import('../../../scripts/lib/resource-pack.mjs');
	await zipFolder(sourceDir, zipPath, {
		kind: 'script',
		path: name,
		version: manifest.version,
		minEditorVersion: manifest.yami?.minEditorVersion ?? '',
		projectVersion: manifest.yami?.projectVersion ?? ''
	});
	const hashes = await hashFile(zipPath, ['md5', 'sha1', 'sha256']);
	const entry = {
		path: name,
		realPath: sourceDir,
		version: manifest.version,
		minEditorVersion: manifest.yami?.minEditorVersion ?? '',
		projectVersion: manifest.yami?.projectVersion ?? '',
		...hashes
	};
	fs.writeFileSync(path.join(outDir, `${name}_pack.json`), JSON.stringify(entry, null, 2));
	console.log(`packed: ${zipPath} v${manifest.version}`);
})();
