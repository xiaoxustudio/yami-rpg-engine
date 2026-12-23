import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface PluginPackageSignature {
	algorithm: string;
	keyId: string;
	signature: string;
	integrity?: string;
}

export interface PluginPackageMetadata {
	schemaVersion: number;
	id: string;
	version: string;
	displayName: string;
	description: string;
	engines: Record<string, string>;
	file: string;
	sha256: string;
	size: number;
	integrity: string | null;
	signature: PluginPackageSignature | null;
}

interface ZipEntry {
	path: string;
	data: Buffer | string;
}

interface RawManifest {
	id?: unknown;
	version?: unknown;
	displayName?: unknown;
	description?: unknown;
	engines?: unknown;
	signature?: unknown;
	[key: string]: unknown;
}

export interface PluginPackResult {
	outputPath: string;
	metadata: PluginPackageMetadata;
}

export interface PluginIndexResult {
	outputPath: string;
	index: {
		schemaVersion: number;
		generatedAt: string;
		plugins: PluginPackageMetadata[];
	};
}

const CRC_TABLE = (() => {
	const table = new Int32Array(256);
	for (let index = 0; index < 256; index++) {
		let value = index;
		for (let bit = 0; bit < 8; bit++) {
			value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
		}
		table[index] = value;
	}
	return table;
})();

export function crc32(buffer: Buffer): number {
	let crc = -1;
	for (const byte of buffer) {
		crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
	}
	return (crc ^ -1) >>> 0;
}

function dosDateTime(date: Date): { time: number; day: number } {
	const year = Math.max(1980, date.getFullYear());
	const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
	const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
	return { time, day };
}

export function createStoredZip(entries: ZipEntry[], timestamp = new Date()): Buffer {
	const { time, day } = dosDateTime(timestamp);
	const locals: Buffer[] = [];
	const centrals: Buffer[] = [];
	let offset = 0;
	const sorted = [...entries].sort((left, right) => left.path.localeCompare(right.path));
	for (const entry of sorted) {
		const name = Buffer.from(entry.path.replace(/\\/g, '/'), 'utf8');
		const data = Buffer.from(entry.data);
		const crc = crc32(data);
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4);
		local.writeUInt16LE(0x0800, 6);
		local.writeUInt16LE(0, 8);
		local.writeUInt16LE(time, 10);
		local.writeUInt16LE(day, 12);
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(data.length, 18);
		local.writeUInt32LE(data.length, 22);
		local.writeUInt16LE(name.length, 26);
		local.writeUInt16LE(0, 28);
		const central = Buffer.alloc(46);
		central.writeUInt32LE(0x02014b50, 0);
		central.writeUInt16LE(20, 4);
		central.writeUInt16LE(20, 6);
		central.writeUInt16LE(0x0800, 8);
		central.writeUInt16LE(0, 10);
		central.writeUInt16LE(time, 12);
		central.writeUInt16LE(day, 14);
		central.writeUInt32LE(crc, 16);
		central.writeUInt32LE(data.length, 20);
		central.writeUInt32LE(data.length, 24);
		central.writeUInt16LE(name.length, 28);
		central.writeUInt16LE(0, 30);
		central.writeUInt16LE(0, 32);
		central.writeUInt16LE(0, 34);
		central.writeUInt16LE(0, 36);
		central.writeUInt32LE(0, 38);
		central.writeUInt32LE(offset, 42);
		locals.push(local, name, data);
		centrals.push(central, name);
		offset += local.length + name.length + data.length;
	}
	const localBuffer = Buffer.concat(locals);
	const centralBuffer = Buffer.concat(centrals);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(0, 4);
	end.writeUInt16LE(0, 6);
	end.writeUInt16LE(sorted.length, 8);
	end.writeUInt16LE(sorted.length, 10);
	end.writeUInt32LE(centralBuffer.length, 12);
	end.writeUInt32LE(localBuffer.length, 16);
	end.writeUInt16LE(0, 20);
	return Buffer.concat([localBuffer, centralBuffer, end]);
}

export function readZipEntries(buffer: Buffer): Array<{ path: string; data: Buffer }> {
	let endOffset = -1;
	for (let index = buffer.length - 22; index >= Math.max(0, buffer.length - 65557); index--) {
		if (buffer.readUInt32LE(index) === 0x06054b50) {
			endOffset = index;
			break;
		}
	}
	if (endOffset === -1) throw new Error('invalid zip: missing end of central directory');
	const count = buffer.readUInt16LE(endOffset + 10);
	let cursor = buffer.readUInt32LE(endOffset + 16);
	const entries: Array<{ path: string; data: Buffer }> = [];
	for (let index = 0; index < count; index++) {
		if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
			throw new Error('invalid zip: bad central directory entry');
		}
		const method = buffer.readUInt16LE(cursor + 10);
		const compressedSize = buffer.readUInt32LE(cursor + 20);
		const nameLength = buffer.readUInt16LE(cursor + 28);
		const extraLength = buffer.readUInt16LE(cursor + 30);
		const commentLength = buffer.readUInt16LE(cursor + 32);
		const localOffset = buffer.readUInt32LE(cursor + 42);
		const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
		const localNameLength = buffer.readUInt16LE(localOffset + 26);
		const localExtraLength = buffer.readUInt16LE(localOffset + 28);
		const dataStart = localOffset + 30 + localNameLength + localExtraLength;
		const raw = buffer.subarray(dataStart, dataStart + compressedSize);
		const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null;
		if (data === null) throw new Error(`unsupported zip compression method ${method}`);
		entries.push({ path: name, data });
		cursor += 46 + nameLength + extraLength + commentLength;
	}
	return entries;
}

export function sha256Hex(buffer: Buffer | string): string {
	return crypto.createHash('sha256').update(buffer).digest('hex');
}

function collectFiles(dir: string, prefix = ''): string[] {
	const files: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
		const absolute = path.join(dir, entry.name);
		if (entry.isDirectory()) files.push(...collectFiles(absolute, relative));
		else if (entry.isFile() && !relative.endsWith('.yami-plugin')) files.push(relative);
	}
	return files.sort((left, right) => left.localeCompare(right));
}

export function packPlugin({
	dir,
	out,
	keyFile,
	timestamp = new Date()
}: {
	dir: string;
	out?: string;
	keyFile?: string;
	timestamp?: Date;
}): PluginPackResult {
	const distDir = path.join(dir, 'dist');
	const manifestPath = path.join(distDir, 'manifest.json');
	if (!fs.existsSync(manifestPath)) {
		throw new Error(`[yami] 缺少 ${manifestPath}，请先运行 ymext build`);
	}
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as RawManifest;
	const id = manifest.id;
	if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/.test(id)) {
		throw new Error('[yami] manifest.id 非法');
	}
	const version = manifest.version;
	if (typeof version !== 'string' || !/^\d+\.\d+\.\d+/.test(version)) {
		throw new Error('[yami] manifest.version 必须是 x.y.z 语义化版本');
	}
	const files = collectFiles(distDir);
	const hashes: Record<string, string> = {};
	for (const relative of files) {
		if (relative === 'integrity.json' || relative === 'signature.json') continue;
		hashes[relative] = sha256Hex(fs.readFileSync(path.join(distDir, relative)));
	}
	const integrity = { schemaVersion: 1, algorithm: 'sha256', files: hashes };
	const integrityBytes = Buffer.from(`${JSON.stringify(integrity, null, 2)}\n`, 'utf8');
	const entries: ZipEntry[] = files
		.filter((relative) => relative !== 'integrity.json' && relative !== 'signature.json')
		.map((relative) => ({
			path: relative,
			data: fs.readFileSync(path.join(distDir, relative))
		}));
	entries.push({ path: 'integrity.json', data: integrityBytes });
	let signature: PluginPackageSignature | null = null;
	if (keyFile) {
		const privateKey = crypto.createPrivateKey(fs.readFileSync(keyFile, 'utf8'));
		const publicKey = crypto.createPublicKey(privateKey);
		const publicDer = publicKey.export({ type: 'spki', format: 'der' });
		const keyId = sha256Hex(publicDer).slice(0, 16);
		const signatureBytes = crypto.sign(null, integrityBytes, privateKey);
		signature = {
			algorithm: 'ed25519',
			keyId,
			integrity: `sha256:${sha256Hex(integrityBytes)}`,
			signature: signatureBytes.toString('base64')
		};
		entries.push({
			path: 'signature.json',
			data: Buffer.from(`${JSON.stringify(signature, null, 2)}\n`, 'utf8')
		});
	}
	const zip = createStoredZip(entries, timestamp);
	const outputPath = out
		? path.resolve(out)
		: path.join(dir, 'packages', `${id}-${version}.yami-plugin`);
	fs.mkdirSync(path.dirname(outputPath), { recursive: true });
	fs.writeFileSync(outputPath, zip);
	const engines =
		manifest.engines && typeof manifest.engines === 'object'
			? (manifest.engines as Record<string, string>)
			: {};
	const metadata: PluginPackageMetadata = {
		schemaVersion: 1,
		id,
		version,
		displayName: typeof manifest.displayName === 'string' ? manifest.displayName : id,
		description: typeof manifest.description === 'string' ? manifest.description : '',
		engines,
		file: path.basename(outputPath),
		sha256: sha256Hex(zip),
		size: zip.length,
		integrity: `sha256:${sha256Hex(integrityBytes)}`,
		signature: signature
			? {
					algorithm: signature.algorithm,
					keyId: signature.keyId,
					signature: signature.signature
				}
			: null
	};
	fs.writeFileSync(`${outputPath}.json`, `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
	return { outputPath, metadata };
}

export function buildRegistryIndex({ dir, out }: { dir: string; out?: string }): PluginIndexResult {
	const root = path.resolve(dir);
	const packages: PluginPackageMetadata[] = [];
	const walk = (current: string): void => {
		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const absolute = path.join(current, entry.name);
			if (entry.isDirectory()) {
				if (!entry.name.startsWith('.')) walk(absolute);
				continue;
			}
			if (!entry.name.endsWith('.yami-plugin')) continue;
			const buffer = fs.readFileSync(absolute);
			const zipEntries = readZipEntries(buffer);
			const readJson = (name: string): unknown => {
				const found = zipEntries.find((item) => item.path === name);
				return found ? JSON.parse(found.data.toString('utf8')) : null;
			};
			const manifest = readJson('manifest.json') as RawManifest | null;
			if (
				!manifest ||
				typeof manifest.id !== 'string' ||
				typeof manifest.version !== 'string'
			) {
				continue;
			}
			const signature = readJson('signature.json') as Record<string, unknown> | null;
			const integrity = readJson('integrity.json') as Record<string, unknown> | null;
			const engines =
				manifest.engines && typeof manifest.engines === 'object'
					? (manifest.engines as Record<string, string>)
					: {};
			packages.push({
				schemaVersion: 1,
				id: manifest.id,
				version: manifest.version,
				displayName:
					typeof manifest.displayName === 'string' ? manifest.displayName : manifest.id,
				description: typeof manifest.description === 'string' ? manifest.description : '',
				engines,
				file: path.relative(root, absolute).replace(/\\/g, '/'),
				sha256: sha256Hex(buffer),
				size: buffer.length,
				integrity: integrity
					? `sha256:${sha256Hex(Buffer.from(`${JSON.stringify(integrity, null, 2)}\n`, 'utf8'))}`
					: null,
				signature:
					signature &&
					typeof signature.algorithm === 'string' &&
					typeof signature.keyId === 'string' &&
					typeof signature.signature === 'string'
						? {
								algorithm: signature.algorithm,
								keyId: signature.keyId,
								signature: signature.signature
							}
						: null
			});
		}
	};
	walk(root);
	packages.sort(
		(left, right) =>
			left.id.localeCompare(right.id) || left.version.localeCompare(right.version)
	);
	const index = { schemaVersion: 1, generatedAt: new Date().toISOString(), plugins: packages };
	const outputPath = out ? path.resolve(out) : path.join(root, 'index.json');
	fs.mkdirSync(path.dirname(outputPath), { recursive: true });
	fs.writeFileSync(outputPath, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
	return { outputPath, index };
}
