import { contextBridge } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import yauzl from 'yauzl';

type ZipEntryShape = { fileName: string };
type ZipFileShape = {
	readEntry(): void;
	on(event: 'entry', listener: (entry: ZipEntryShape) => void): void;
	on(event: 'end' | 'error', listener: (err: unknown) => void): void;
	openReadStream(
		entry: ZipEntryShape,
		callback: (err: unknown, stream: NodeJS.ReadableStream) => void
	): void;
};

const readEntry = (zipPath: string, entryName: string): Promise<string | null> =>
	new Promise((resolve, reject) => {
		yauzl.open(zipPath, { lazyEntries: true }, (err: unknown, zipfile: ZipFileShape) => {
			if (err) return reject(err);
			let settled = false;
			let found = false;
			zipfile.on('entry', (entry: ZipEntryShape) => {
				if (entry.fileName !== entryName) {
					zipfile.readEntry();
					return;
				}
				found = true;
				zipfile.openReadStream(
					entry,
					(streamError: unknown, stream: NodeJS.ReadableStream) => {
						if (streamError) return reject(streamError);
						const chunks: Buffer[] = [];
						let size = 0;
						stream.on('data', (chunk: Buffer) => {
							size += chunk.length;
							if (size <= 64 * 1024) chunks.push(chunk);
						});
						stream.on('end', () => {
							settled = true;
							resolve(
								size <= 64 * 1024 ? Buffer.concat(chunks).toString('utf8') : null
							);
						});
						stream.on('error', reject);
					}
				);
			});
			zipfile.on('end', () => {
				if (!settled && !found) resolve(null);
			});
			zipfile.on('error', reject);
			zipfile.readEntry();
		});
	});

const unzip = (
	zipPath: string,
	outputDir: string,
	onProgress?: (progress: number) => void
): Promise<string> =>
	new Promise((resolve, reject) => {
		let totalFiles = 0;
		let extractedFiles = 0;
		yauzl.open(zipPath, { lazyEntries: true }, (err: unknown, zipfile: ZipFileShape) => {
			if (err) return reject(err);
			const root = path.resolve(outputDir);
			zipfile.on('entry', (entry: ZipEntryShape) => {
				const destPath = path.resolve(root, entry.fileName);
				const relative = path.relative(root, destPath);
				if (relative.startsWith('..') || path.isAbsolute(relative)) {
					reject(new Error(`zip entry escapes output directory: ${entry.fileName}`));
					return;
				}
				if (entry.fileName.endsWith('/')) {
					fs.mkdirSync(destPath, { recursive: true });
					zipfile.readEntry();
					return;
				}
				totalFiles++;
				fs.mkdirSync(path.dirname(destPath), { recursive: true });
				zipfile.openReadStream(
					entry,
					(streamError: unknown, readStream: NodeJS.ReadableStream) => {
						if (streamError) return reject(streamError);
						const writeStream = fs.createWriteStream(destPath);
						readStream.pipe(writeStream);
						writeStream.on('close', () => {
							extractedFiles++;
							onProgress?.(Math.round((extractedFiles / totalFiles) * 100));
							zipfile.readEntry();
						});
					}
				);
			});
			zipfile.on('end', () => resolve('解压完成'));
			zipfile.on('error', (error: unknown) => reject(error));
			zipfile.readEntry();
		});
	});

export function installZipBridge(): void {
	const api = { readEntry, unzip };
	if (process.contextIsolated) {
		contextBridge.exposeInMainWorld('yamiZip', api);
	} else {
		window.yamiZip = api;
	}
}
