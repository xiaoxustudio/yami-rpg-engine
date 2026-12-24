/* oxlint-disable eslint/no-await-in-loop -- 安装流程需要按 zip 条目与版本目录顺序处理 */
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import yauzl from 'yauzl';
import {
	PLUGIN_API_VERSION,
	compareVersions,
	isPluginId,
	parseVersion,
	validateEngines,
	validateManifest,
	type PluginManifest
} from '../../../plugin-sdk/src/index.ts';

export interface TrustedPluginKey {
	keyId?: string;
	publicKey: string;
}

export interface PluginInstallerOptions {
	pluginsDir?: string;
	editorVersion?: string;
	coreVersion?: string;
	pluginApiVersion?: string;
	trustedKeys?: TrustedPluginKey[];
	requireSignature?: boolean;
}

export interface InstalledPluginInfo {
	id: string;
	version: string;
	displayName: string;
	dir: string;
}

export interface PluginInstallResult {
	ok: boolean;
	pluginId?: string;
	version?: string;
	dir?: string;
	updated?: boolean;
	cancelled?: boolean;
	error?: string;
	code?: string;
}

export interface PluginUninstallResult {
	ok: boolean;
	removed?: boolean;
	error?: string;
	code?: string;
}

export interface InstalledPluginSourceInfo {
	id: string;
	version: string;
	displayName: string;
	dir: string;
	dirName: string;
	entry?: string;
	style?: string;
	manifest: PluginManifest;
}

interface ZipEntryShape {
	fileName: string;
	uncompressedSize: number;
}

interface ZipFileShape {
	readEntry(): void;
	close(): void;
	on(event: string, listener: (...args: unknown[]) => void): unknown;
	openReadStream(
		entry: ZipEntryShape,
		callback: (error: Error | null, stream?: AsyncIterable<Buffer>) => void
	): void;
}

const MAX_ZIP_ENTRIES = 2000;
const MAX_ZIP_BYTES = 64 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 32 * 1024 * 1024;

export function defaultPluginsDir(): string {
	return path.join(os.homedir(), '.openyami', 'plugins');
}

const FORBIDDEN_PLUGIN_ACCESS: Array<{ pattern: RegExp; label: string }> = [
	{ pattern: /__nodeRequire\b/, label: 'window.__nodeRequire' },
	{ pattern: /\brequire\s*\(/, label: 'require()' },
	{
		pattern: /\b(?:window|self)\s*(?:\.\s*require\b|\[\s*['"]require['"]\s*\])/,
		label: 'window.require'
	},
	{ pattern: /\bprocess\s*(?:\.|\[)/, label: 'process' },
	{ pattern: /\bglobalThis\b/, label: 'globalThis' },
	{
		pattern: /\b(?:window|self)\s*(?:\.\s*eval\b|\[\s*['"]eval['"]\s*\])/,
		label: 'window.eval'
	},
	{ pattern: /\beval\s*\(/, label: 'eval()' },
	{ pattern: /\bnew\s+Function\s*\(/, label: 'new Function()' },
	{ pattern: /\bFunction\s*\(/, label: 'Function()' },
	{
		pattern:
			/\b(?:from\s*|import\s*\(\s*|import\s+)['"`](?:node:|electron(?:\/[a-z-]+)?|@electron\/remote|fs(?:\/promises)?|path|os|child_process|cluster|dgram|dns|net|tls|http2?|https|stream|zlib|vm|module|worker_threads|readline|repl|inspector|v8|perf_hooks|async_hooks|diagnostics_channel|tty|assert|constants|timers|string_decoder|punycode|domain|crypto|util|buffer|events|url|querystring|fs-extra|yauzl|uglify-js)['"`]/,
		label: 'Node/Electron module import'
	}
];

export function findForbiddenPluginAccess(code: string): { label: string; index: number } | null {
	for (const rule of FORBIDDEN_PLUGIN_ACCESS) {
		const match = rule.pattern.exec(code);
		if (match) return { label: rule.label, index: match.index };
	}
	return null;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function normalizeZipPath(name: string): string | null {
	const normalized = name.replace(/\\/g, '/');
	if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
	const parts = normalized.split('/').filter((part) => part !== '' && part !== '.');
	if (parts.length === 0) return null;
	for (const part of parts) {
		if (part === '..' || part.includes('\0')) return null;
	}
	return parts.join('/');
}

function normalizeRelativeEntry(value: unknown): string | null {
	if (typeof value !== 'string' || value.length === 0) return null;
	if (value.startsWith('./')) return normalizeZipPath(value.slice(2));
	return normalizeZipPath(value);
}

function extractZip(buffer: Buffer, destination: string): Promise<string[]> {
	return new Promise((resolve, reject) => {
		yauzl.fromBuffer(
			buffer,
			{ lazyEntries: true },
			(error: Error | null, zip?: ZipFileShape) => {
				if (error || !zip) {
					reject(error ?? new Error('无法读取插件包'));
					return;
				}
				const written: string[] = [];
				let entries = 0;
				let total = 0;
				let failed = false;
				const fail = (reason: unknown): void => {
					if (failed) return;
					failed = true;
					zip.close();
					reject(reason instanceof Error ? reason : new Error(String(reason)));
				};
				zip.on('error', fail);
				zip.on('end', () => {
					if (!failed) resolve(written);
				});
				zip.on('entry', (rawEntry: unknown) => {
					const entry = rawEntry as ZipEntryShape;
					entries += 1;
					if (entries > MAX_ZIP_ENTRIES) {
						fail(new Error('插件包条目过多'));
						return;
					}
					const relative = normalizeZipPath(entry.fileName);
					if (relative === null) {
						if (entry.fileName.endsWith('/') || entry.fileName.endsWith('\\')) {
							zip.readEntry();
							return;
						}
						fail(new Error(`插件包包含非法路径: ${entry.fileName}`));
						return;
					}
					if (entry.fileName.endsWith('/') || entry.fileName.endsWith('\\')) {
						zip.readEntry();
						return;
					}
					const size = Number(entry.uncompressedSize) || 0;
					total += size;
					if (size > MAX_SINGLE_FILE_BYTES || total > MAX_ZIP_BYTES) {
						fail(new Error('插件包体积超出限制'));
						return;
					}
					void (async () => {
						try {
							const target = path.join(destination, ...relative.split('/'));
							await fs.mkdir(path.dirname(target), { recursive: true });
							const stream = await new Promise<AsyncIterable<Buffer>>(
								(resolveStream, rejectStream) => {
									zip.openReadStream(entry, (streamError, opened) => {
										if (streamError || !opened) {
											rejectStream(
												streamError ?? new Error('无法读取插件包条目')
											);
											return;
										}
										resolveStream(opened);
									});
								}
							);
							const chunks: Buffer[] = [];
							for await (const chunk of stream) {
								chunks.push(Buffer.from(chunk));
							}
							await fs.writeFile(target, Buffer.concat(chunks));
							written.push(relative);
							zip.readEntry();
						} catch (streamError) {
							fail(
								streamError instanceof Error
									? streamError
									: new Error(String(streamError))
							);
						}
					})();
				});
				zip.readEntry();
			}
		);
	});
}

function sha256Hex(data: Buffer | string): string {
	return crypto.createHash('sha256').update(data).digest('hex');
}

async function listFiles(root: string, prefix = ''): Promise<string[]> {
	const files: string[] = [];
	for (const entry of await fs.readdir(root, { withFileTypes: true })) {
		const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (entry.isDirectory()) {
			files.push(...(await listFiles(path.join(root, entry.name), relative)));
		} else if (entry.isFile()) {
			files.push(relative);
		}
	}
	return files.sort();
}

function publicKeyFromText(text: string): crypto.KeyObject | null {
	const trimmed = text.trim();
	if (trimmed.includes('BEGIN PUBLIC KEY')) {
		try {
			return crypto.createPublicKey(trimmed);
		} catch {
			return null;
		}
	}
	try {
		const der = Buffer.from(trimmed, 'base64');
		return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
	} catch {
		return null;
	}
}

function verifySignature(
	integrityBytes: Buffer,
	signatureRaw: string,
	trustedKeys: TrustedPluginKey[]
): { ok: boolean; keyId?: string; error?: string } {
	let parsed: { algorithm?: unknown; keyId?: unknown; signature?: unknown; integrity?: unknown };
	try {
		parsed = JSON.parse(signatureRaw) as typeof parsed;
	} catch {
		return { ok: false, error: '签名文件不是合法 JSON' };
	}
	if (parsed.algorithm !== 'ed25519') return { ok: false, error: '不支持的插件签名算法' };
	if (typeof parsed.keyId !== 'string' || typeof parsed.signature !== 'string') {
		return { ok: false, error: '签名文件缺少 keyId 或 signature' };
	}
	const digest = `sha256:${sha256Hex(integrityBytes)}`;
	if (typeof parsed.integrity === 'string' && parsed.integrity !== digest) {
		return { ok: false, error: '插件签名与完整性清单不匹配' };
	}
	const trusted = trustedKeys.find((entry) => entry.keyId === parsed.keyId);
	if (!trusted) return { ok: false, error: `未受信任的插件签名密钥: ${parsed.keyId}` };
	const publicKey = publicKeyFromText(trusted.publicKey);
	if (!publicKey) return { ok: false, error: '受信任公钥格式无效' };
	const signature = Buffer.from(parsed.signature, 'base64');
	try {
		const valid = crypto.verify(null, integrityBytes, publicKey, signature);
		if (!valid) return { ok: false, error: '插件签名校验失败' };
	} catch (error) {
		return { ok: false, error: `插件签名校验失败: ${errorMessage(error)}` };
	}
	return { ok: true, keyId: parsed.keyId };
}

async function verifyPackage(
	staging: string,
	options: PluginInstallerOptions
): Promise<{ manifest: PluginManifest; signatureKeyId?: string }> {
	const manifestRaw = await fs.readFile(path.join(staging, 'manifest.json'), 'utf8');
	let manifestUnknown: unknown;
	try {
		manifestUnknown = JSON.parse(manifestRaw);
	} catch {
		throw new Error('manifest.json 不是合法 JSON');
	}
	const validation = validateManifest(manifestUnknown);
	const errors = validation.issues.filter((issue) => issue.severity === 'error');
	if (!validation.ok || errors.length > 0) {
		throw new Error(`manifest 校验失败: ${errors[0]?.message ?? '未知错误'}`);
	}
	const manifest = manifestUnknown as PluginManifest;
	const engineIssues = validateEngines(manifest, {
		editor: options.editorVersion,
		core: options.coreVersion ?? '1.0.0',
		pluginApi: options.pluginApiVersion ?? PLUGIN_API_VERSION
	});
	if (engineIssues.some((issue) => issue.severity === 'error')) {
		throw new Error(`插件与当前宿主编译不兼容: ${engineIssues[0]!.message}`);
	}
	const editorEntryRaw = manifest.entries?.editor;
	const entryPath = editorEntryRaw === undefined ? null : normalizeRelativeEntry(editorEntryRaw);
	if (manifest.kind === 'editor' && entryPath === null) {
		throw new Error('manifest 缺少合法的 entries.editor');
	}
	if (editorEntryRaw !== undefined && entryPath === null) {
		throw new Error('manifest 的 entries.editor 非法');
	}
	if (entryPath !== null && !fsSync.existsSync(path.join(staging, ...entryPath.split('/')))) {
		throw new Error(`入口文件不存在: ${entryPath}`);
	}
	const templatePath =
		manifest.kind === 'editor' ? null : normalizeRelativeEntry(manifest.entries?.template);
	if (manifest.kind !== 'editor') {
		if (templatePath === null) throw new Error('manifest 缺少合法的 entries.template');
		if (!fsSync.existsSync(path.join(staging, ...templatePath.split('/')))) {
			throw new Error(`模板负载不存在: ${templatePath}`);
		}
	}
	const stylePath = manifest.entries?.style;
	if (stylePath !== undefined) {
		const normalizedStyle = normalizeRelativeEntry(stylePath);
		if (
			normalizedStyle === null ||
			!fsSync.existsSync(path.join(staging, ...normalizedStyle.split('/')))
		) {
			throw new Error(`样式入口不存在: ${String(stylePath)}`);
		}
	}
	const integrityRaw = await fs.readFile(path.join(staging, 'integrity.json'), 'utf8');
	let integrity: { algorithm?: unknown; files?: unknown };
	try {
		integrity = JSON.parse(integrityRaw) as typeof integrity;
	} catch {
		throw new Error('integrity.json 不是合法 JSON');
	}
	if (
		integrity.algorithm !== 'sha256' ||
		!integrity.files ||
		typeof integrity.files !== 'object'
	) {
		throw new Error('integrity.json 格式无效');
	}
	const expected = integrity.files as Record<string, unknown>;
	const actualFiles = (await listFiles(staging)).filter(
		(file) => file !== 'integrity.json' && file !== 'signature.json'
	);
	const expectedKeys = Object.keys(expected).sort();
	if (
		expectedKeys.length !== actualFiles.length ||
		expectedKeys.some((key, index) => key !== actualFiles[index])
	) {
		throw new Error('插件包文件清单与完整性清单不一致');
	}
	for (const file of actualFiles) {
		const expectedHash = expected[file];
		if (typeof expectedHash !== 'string' || !/^[a-f0-9]{64}$/.test(expectedHash)) {
			throw new Error(`完整性清单缺少 ${file} 的哈希`);
		}
		const actualHash = sha256Hex(await fs.readFile(path.join(staging, ...file.split('/'))));
		if (actualHash !== expectedHash) throw new Error(`插件包文件校验失败: ${file}`);
	}
	for (const file of actualFiles) {
		if (!/\.(?:m?js|cjs)$/i.test(file)) continue;
		const code = await fs.readFile(path.join(staging, ...file.split('/')), 'utf8');
		const violation = findForbiddenPluginAccess(code);
		if (violation) {
			throw new Error(`插件包包含禁止的宿主访问（${violation.label}）: ${file}`);
		}
	}
	const signaturePath = path.join(staging, 'signature.json');
	let signatureKeyId: string | undefined;
	if (fsSync.existsSync(signaturePath)) {
		const verified = verifySignature(
			Buffer.from(integrityRaw, 'utf8'),
			await fs.readFile(signaturePath, 'utf8'),
			options.trustedKeys ?? []
		);
		if (!verified.ok) throw new Error(verified.error ?? '插件签名无效');
		signatureKeyId = verified.keyId;
	} else if (options.requireSignature === true) {
		throw new Error('插件包缺少签名');
	}
	return { manifest, signatureKeyId };
}

async function removeIfExists(target: string): Promise<void> {
	await fs.rm(target, { recursive: true, force: true });
}

export async function installPluginPackage(
	packagePath: string,
	options: PluginInstallerOptions = {}
): Promise<PluginInstallResult> {
	const pluginsDir = options.pluginsDir ?? defaultPluginsDir();
	let staging: string | null = null;
	let backup: string | null = null;
	let targetDir: string | null = null;
	try {
		if (typeof packagePath !== 'string' || packagePath.length === 0) {
			return { ok: false, code: 'INVALID_PACKAGE', error: '未提供插件包路径' };
		}
		const buffer = await fs.readFile(packagePath);
		await fs.mkdir(pluginsDir, { recursive: true });
		staging = path.join(pluginsDir, `.staging-${crypto.randomUUID()}`);
		await fs.mkdir(staging, { recursive: true });
		await extractZip(buffer, staging);
		const verified = await verifyPackage(staging, options);
		const { manifest } = verified;
		const pluginDir = path.join(pluginsDir, manifest.id);
		targetDir = path.join(pluginDir, manifest.version);
		let hadVersions = false;
		if (fsSync.existsSync(pluginDir)) {
			const existing = await fs.readdir(pluginDir, { withFileTypes: true });
			hadVersions = existing.some((entry) => entry.isDirectory());
		}
		await fs.mkdir(pluginDir, { recursive: true });
		if (fsSync.existsSync(targetDir)) {
			backup = path.join(pluginsDir, `.backup-${crypto.randomUUID()}`);
			await fs.rename(targetDir, backup);
		}
		try {
			await fs.rename(staging, targetDir);
			staging = null;
		} catch (moveError) {
			if (backup) {
				await fs.rename(backup, targetDir).catch(() => undefined);
				backup = null;
			}
			throw moveError;
		}
		if (backup) {
			await removeIfExists(backup);
			backup = null;
		}
		const versionDirs = await fs.readdir(pluginDir, { withFileTypes: true });
		for (const entry of versionDirs) {
			if (!entry.isDirectory() || entry.name === manifest.version) continue;
			await removeIfExists(path.join(pluginDir, entry.name));
		}
		return {
			ok: true,
			pluginId: manifest.id,
			version: manifest.version,
			dir: targetDir,
			updated: hadVersions
		};
	} catch (error) {
		if (staging) await removeIfExists(staging).catch(() => undefined);
		if (backup && targetDir && !fsSync.existsSync(targetDir)) {
			await fs.rename(backup, targetDir).catch(() => undefined);
		}
		return { ok: false, code: 'INSTALL_FAILED', error: errorMessage(error) };
	}
}

export async function uninstallPlugin(
	pluginId: string,
	options: PluginInstallerOptions = {}
): Promise<PluginUninstallResult> {
	if (!isPluginId(pluginId)) {
		return { ok: false, code: 'INVALID_PLUGIN_ID', error: '插件 id 非法' };
	}
	const pluginsDir = options.pluginsDir ?? defaultPluginsDir();
	const pluginDir = path.join(pluginsDir, pluginId);
	if (!fsSync.existsSync(pluginDir)) return { ok: true, removed: false };
	const trash = path.join(pluginsDir, `.trash-${crypto.randomUUID()}`);
	try {
		await fs.rename(pluginDir, trash);
	} catch (error) {
		return { ok: false, code: 'UNINSTALL_FAILED', error: errorMessage(error) };
	}
	try {
		await fs.rm(trash, { recursive: true, force: true });
	} catch (error) {
		await fs.rename(trash, pluginDir).catch(() => undefined);
		return { ok: false, code: 'UNINSTALL_FAILED', error: errorMessage(error) };
	}
	return { ok: true, removed: true };
}

export async function listInstalledPlugins(
	options: PluginInstallerOptions = {}
): Promise<InstalledPluginInfo[]> {
	const pluginsDir = options.pluginsDir ?? defaultPluginsDir();
	if (!fsSync.existsSync(pluginsDir)) return [];
	const result: InstalledPluginInfo[] = [];
	for (const pluginEntry of await fs.readdir(pluginsDir, { withFileTypes: true })) {
		if (!pluginEntry.isDirectory() || pluginEntry.name.startsWith('.')) continue;
		if (!isPluginId(pluginEntry.name)) continue;
		const pluginDir = path.join(pluginsDir, pluginEntry.name);
		for (const versionEntry of await fs.readdir(pluginDir, { withFileTypes: true })) {
			if (!versionEntry.isDirectory() || versionEntry.name.startsWith('.')) continue;
			const dir = path.join(pluginDir, versionEntry.name);
			const manifestPath = path.join(dir, 'manifest.json');
			if (!fsSync.existsSync(manifestPath)) continue;
			try {
				const manifest = JSON.parse(
					await fs.readFile(manifestPath, 'utf8')
				) as PluginManifest;
				if (!validateManifest(manifest).ok) continue;
				result.push({
					id: manifest.id,
					version: manifest.version,
					displayName: manifest.displayName ?? manifest.id,
					dir
				});
			} catch {
				continue;
			}
		}
	}
	result.sort((left, right) => left.id.localeCompare(right.id));
	return result;
}

export function parseTrustedKeys(value: string | undefined): TrustedPluginKey[] {
	if (!value || value.trim() === '') return [];
	let raw = value.trim();
	if (!raw.startsWith('[') && !raw.startsWith('{')) {
		try {
			raw = fsSync.readFileSync(raw, 'utf8');
		} catch {
			return [];
		}
	}
	try {
		const parsed = JSON.parse(raw) as unknown;
		const list = Array.isArray(parsed)
			? parsed
			: parsed &&
				  typeof parsed === 'object' &&
				  Array.isArray((parsed as { keys?: unknown }).keys)
				? (parsed as { keys: unknown[] }).keys
				: [];
		const keys: TrustedPluginKey[] = [];
		for (const item of list) {
			if (!item || typeof item !== 'object') continue;
			const record = item as { keyId?: unknown; publicKey?: unknown };
			if (typeof record.publicKey !== 'string') continue;
			keys.push({
				keyId: typeof record.keyId === 'string' ? record.keyId : undefined,
				publicKey: record.publicKey
			});
		}
		return keys;
	} catch {
		return [];
	}
}

function compareVersionNames(left: string, right: string): number {
	const a = parseVersion(left);
	const b = parseVersion(right);
	if (a && b) return compareVersions(a, b);
	return left.localeCompare(right);
}

export async function discoverInstalledPluginSources(
	options: PluginInstallerOptions = {}
): Promise<InstalledPluginSourceInfo[]> {
	const pluginsDir = options.pluginsDir ?? defaultPluginsDir();
	if (!fsSync.existsSync(pluginsDir)) return [];
	const result: InstalledPluginSourceInfo[] = [];
	for (const pluginEntry of await fs.readdir(pluginsDir, { withFileTypes: true })) {
		if (!pluginEntry.isDirectory() || pluginEntry.name.startsWith('.')) continue;
		const pluginDir = path.join(pluginsDir, pluginEntry.name);
		let versions: string[];
		try {
			versions = (await fs.readdir(pluginDir, { withFileTypes: true }))
				.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
				.map((entry) => entry.name);
		} catch {
			continue;
		}
		versions.sort(compareVersionNames).reverse();
		for (const version of versions) {
			const dir = path.join(pluginDir, version);
			const manifestPath = path.join(dir, 'manifest.json');
			if (!fsSync.existsSync(manifestPath)) continue;
			try {
				const verified = await verifyPackage(dir, options);
				const manifest = verified.manifest;
				const entries = manifest.entries ?? {};
				const entry = typeof entries.editor === 'string' ? entries.editor : undefined;
				const style = typeof entries.style === 'string' ? entries.style : undefined;
				result.push({
					id: manifest.id,
					version,
					displayName: manifest.displayName ?? manifest.id,
					dir,
					dirName: pluginEntry.name,
					entry,
					style,
					manifest
				});
				break;
			} catch {
				continue;
			}
		}
	}
	result.sort((left, right) => left.id.localeCompare(right.id));
	return result;
}
