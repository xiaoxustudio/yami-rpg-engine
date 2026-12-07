import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import archiver from 'archiver';

export const HASH_ALGORITHMS = ['md5', 'sha1', 'sha256'];

export function hashFile(filePath, algorithms = HASH_ALGORITHMS) {
	return new Promise((resolvePromise, reject) => {
		const hashers = algorithms.map((algo) => [algo, createHash(algo)]);
		const stream = createReadStream(filePath);
		stream.on('data', (chunk) => {
			for (const [, hasher] of hashers) hasher.update(chunk);
		});
		stream.on('end', () => {
			const out = {};
			for (const [algo, hasher] of hashers) out[algo] = hasher.digest('hex');
			resolvePromise(out);
		});
		stream.on('error', reject);
	});
}

export function zipFolder(src, out, metadata) {
	return new Promise((resolvePromise, reject) => {
		if (!existsSync(src)) {
			reject(new Error(`源目录不存在: ${src}`));
			return;
		}
		mkdirSync(dirname(out), { recursive: true });
		const output = createWriteStream(out);
		const archive = archiver('zip', { zlib: { level: 9 } });
		output.on('close', resolvePromise);
		archive.on('error', reject);
		archive.pipe(output);
		archive.append(`${JSON.stringify(metadata, null, 2)}\n`, { name: 'resource.json' });
		archive.directory(src, false);
		void archive.finalize();
	});
}
