import Path from 'node:path';
import { fs, yauzl } from './constants.ts';

type ZipEntryShape = { fileName: string };
type ZipFileShape = {
	readEntry(): void;
	on(event: 'entry', listener: (entry: ZipEntryShape) => void): void;
	on(event: 'end' | 'error', listener: (err: unknown) => void): void;
	openReadStream(
		entry: ZipEntryShape,
		callback: (err: unknown, readStream: NodeJS.ReadableStream) => void
	): void;
};

export const readZipEntry = (zipPath: string, entryName: string) =>
	new Promise<string | null>((resolve, reject) => {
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

export const unzipWithProgress = async ({
	zipPath,
	outputDir,
	onProgress
}: {
	zipPath: string;
	outputDir: string;
	onProgress: (progress: number) => void;
}) => {
	return new Promise((resolve, reject) => {
		let totalFiles = 0;
		let extractedFiles = 0;

		yauzl.open(zipPath, { lazyEntries: true }, (err: unknown, zipfile: ZipFileShape) => {
			if (err) return reject(err);
			zipfile.on('entry', (entry: ZipEntryShape) => {
				if (!entry.fileName.endsWith('/')) totalFiles++;
			});
			zipfile.readEntry();
			zipfile.on('entry', (entry: ZipEntryShape) => {
				const root = Path.resolve(outputDir);
				const destPath = Path.resolve(root, entry.fileName);
				const relative = Path.relative(root, destPath);
				if (relative.startsWith('..') || Path.isAbsolute(relative)) {
					reject(new Error(`zip entry escapes output directory: ${entry.fileName}`));
					return;
				}

				if (entry.fileName.endsWith('/')) {
					fs.ensureDirSync(destPath);
					zipfile.readEntry();
					return;
				}

				fs.ensureDirSync(Path.dirname(destPath));

				zipfile.openReadStream(entry, (err: unknown, readStream: NodeJS.ReadableStream) => {
					if (err) return reject(err);

					const writeStream = fs.createWriteStream(destPath);
					readStream.pipe(writeStream);

					writeStream.on('close', () => {
						extractedFiles++;
						const progress = Math.round((extractedFiles / totalFiles) * 100);
						onProgress?.(progress);

						zipfile.readEntry();
					});
				});
			});

			zipfile.on('end', () => {
				resolve('解压完成');
			});

			zipfile.on('error', (err: unknown) => {
				reject(err);
			});
		});
	});
};
