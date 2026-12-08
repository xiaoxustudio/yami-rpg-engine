import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { Window } from '@app/tools/window-object.ts';
import { GlobalPath, Path } from '@app/utils/config';
import { SettingConfig } from '@app/services/project/setting-config';
import { PING_SLOW_MS, PING_WARN_MS } from '@app/constants/editor.ts';
import { getResourceStore, type ResourceRow } from '@app/stores/resource';
import { RESOURCE_REPO, fetchResourceReleases, type RemoteResource } from './resource-release.ts';

import { Net } from '@app/services/ipc/net.ts';
import {
	fs,
	PackMeta,
	TemplatesPath,
	isNoResource,
	NoResourceObj,
	readZipEntry,
	unzipWithProgress,
	setPackMeta,
	setNoResourceObj
} from './global.ts';
import { getYamiI18n } from '@app/i18n';
import { compareSemver, isValidSemver } from '@app/utils/semver';
import { checkMinEditorVersion } from './resource-compat.ts';
import { version as editorVersion } from '../../package.json';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});

const DEFAULT_GITHUB_PROXIES = [
	'https://cdn.gh-proxy.com/',
	'https://ghfast.top/',
	'https://gh.jasonzeng.dev/'
];

const normalizeProxy = (value: string): string => (value.endsWith('/') ? value : `${value}/`);

async function sha256Hex(data: Uint8Array): Promise<string> {
	const bytes = new Uint8Array(data.length);
	bytes.set(data);
	const digest = await crypto.subtle.digest('SHA-256', bytes.buffer as ArrayBuffer);
	return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

interface LocalResourceManifest {
	path?: string;
	name?: string;
	version?: string;
	file?: string;
	sha256?: string;
	minEditorVersion?: string;
}

const readLocalManifest = (filePath: string): LocalResourceManifest | null => {
	try {
		const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as LocalResourceManifest;
		return parsed && typeof parsed === 'object' ? parsed : null;
	} catch {
		return null;
	}
};

const inferLocalZip = (basename: string): { key: string; version?: string } | null => {
	const electron = /^electron-(.+)_(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.zip$/.exec(basename);
	if (electron) return { key: `electron-${electron[1]}`, version: electron[2] };
	const packed = /^(.+)_pack\.zip$/.exec(basename);
	if (packed) return { key: packed[1] };
	return null;
};

const safeResourceKey = (key: string): boolean =>
	/^[A-Za-z0-9._-]+$/.test(key) && key !== '.' && key !== '..';

export const Resources = new (class {
	private _cancels = new Map<string, () => void>();
	private _speedMarks = new Map<string, { loaded: number; time: number }>();
	private remoteResources = new Map<string, RemoteResource>();

	_fastGithubArray: string[] = [...DEFAULT_GITHUB_PROXIES];

	get fastGithubPrefix() {
		return this.downloadPrefixes[0] ?? '';
	}

	private get downloadPrefixes(): string[] {
		const config = SettingConfig.config?.github?.accelerationNode || 'auto';
		if (config === 'none') return [];
		const list = (this._fastGithubArray.length ? this._fastGithubArray : DEFAULT_GITHUB_PROXIES)
			.filter((url) => typeof url === 'string' && url.startsWith('https://'))
			.map(normalizeProxy);
		if (config === 'auto') return [...new Set(list)];
		const match = config.match(/^node(\d+)$/);
		if (match) {
			const index = parseInt(match[1]) - 1;
			if (index >= 0 && index < list.length) return [list[index]];
		}
		return list.slice(0, 1);
	}

	downloadUrls(url: string): string[] {
		if (!/^https:\/\/github\.com\//i.test(url)) return [url];
		return [...this.downloadPrefixes.map((prefix) => `${prefix}${url}`), url];
	}

	loaded = false;

	constructor() {
		void this.updateFastGithubArray().then((data) => {
			this._fastGithubArray = data;
		});
	}

	async updateFastGithubArray() {
		const url =
			'https://cdn.jsdelivr.net/gh/xiaoxustudio/yami-rpg-engine@main/packages/editor/jsons/fastGithubArray.json';
		try {
			const response = await fetch(url, {
				cache: 'no-cache',
				headers: {
					Accept: 'application/json'
				}
			});

			if (!response.ok) return [...DEFAULT_GITHUB_PROXIES];
			const data = (await response.json()) as unknown;
			const list = Array.isArray(data)
				? data.filter(
						(item): item is string =>
							typeof item === 'string' && item.startsWith('https://')
					)
				: [];
			return list.length > 0 ? list : [...DEFAULT_GITHUB_PROXIES];
		} catch (err) {
			console.warn('获取失败', err);
			return [...DEFAULT_GITHUB_PROXIES];
		}
	}

	async refreshRemote() {
		const store = getResourceStore();
		store.setNodeText(`GitHub: ${RESOURCE_REPO.owner}/${RESOURCE_REPO.repo}`);
		store.setPing('Ping: 正在连接 GitHub...', '#888');
		const start = Date.now();
		try {
			const resources = await fetchResourceReleases();
			this.remoteResources = new Map(resources.map((item) => [item.key, item]));
			this.mergeRows();
			const ping = Date.now() - start;
			const color =
				ping > PING_WARN_MS ? '#f44336' : ping > PING_SLOW_MS ? '#ff9800' : '#4caf50';
			store.setPing(`Ping: ${ping}ms`, color);
		} catch (error: unknown) {
			store.setPing('Ping: GitHub API 失败', '#f44336');
			console.warn('fetchResourceReleases failed:', error);
		}
	}

	private mergeRows() {
		setNoResourceObj(isNoResource());
		const keys = new Set(Object.keys(NoResourceObj));
		for (const key of this.remoteResources.keys()) keys.add(key);
		const rows = [...keys].map((key) => this.blankRow(key));
		getResourceStore().setRows(rows);
		for (const row of rows) this.refreshRow(row);
	}

	private async resolveSha256(remote: RemoteResource): Promise<string> {
		if (remote.sha256) return remote.sha256;
		if (!remote.manifestUrl) return '';
		for (const url of this.downloadUrls(remote.manifestUrl)) {
			try {
				// oxlint-disable-next-line no-await-in-loop
				const response = await Net.get(url, {
					headers: { Accept: 'application/json' }
				});
				if (typeof response.data?.sha256 === 'string') return response.data.sha256;
			} catch (error: unknown) {
				console.warn('读取资源 manifest 失败:', error);
			}
		}
		return '';
	}

	async initialize() {
		setPackMeta(this.readTemplate());
		setNoResourceObj(isNoResource());
		void this.refreshRemote();
	}

	/** 「打开目录」按钮（原为 initialize() 里注册到 resource-open-dir 元素上的 click） */
	openDir() {
		YamiIpc.send.openPath(GlobalPath);
	}

	async getRemoteAnnouncement() {
		try {
			const response = await fetch(
				'https://api.github.com/repos/xiaoxustudio/yami-rpg-engine/releases'
			);
			if (!response.ok) throw new Error('Failed to fetch announcement');
			const jj = await response.json();
			return jj[jj.length - 1].body;
		} catch (error: unknown) {
			console.warn('Failed to load community announcement:', error);
			return '';
		}
	}

	getFirstAnnouncementContent(text: string) {
		if (!text) return '';

		const lines = text.split('\n');
		const contentLines = [];
		let foundFirstDate = false;

		const dateRegex = /^\s*\d{4}-\d{2}-\d{2}/;

		for (const line of lines) {
			const isDateLine = dateRegex.test(line);

			if (isDateLine) {
				if (!foundFirstDate) {
					foundFirstDate = true;
					continue;
				} else {
					break;
				}
			}

			if (foundFirstDate) {
				contentLines.push(line);
			}
		}

		return contentLines.join('\n').trim();
	}

	/** @description 0 版本一致 | 1 v1版本大 | -1 v2版本大 */
	compareVersions(v1: string, v2: string) {
		return compareSemver(v1, v2);
	}

	checkResources() {
		setNoResourceObj(isNoResource());
		return (
			NoResourceObj &&
			// oxlint-disable-next-line no-explicit-any
			Object.values<any>(NoResourceObj).every((v) => (typeof v === 'boolean' ? v : v.check))
		);
	}

	formatFileSize(bytes: number) {
		if (bytes < 1024) {
			return `${bytes} B`;
		} else if (bytes < 1024 * 1024) {
			return `${(bytes / 1024).toFixed(2)} KB`;
		} else if (bytes < 1024 * 1024 * 1024) {
			return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
		} else {
			return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
		}
	}

	readTemplate() {
		const tempPath = Path.resolve(TemplatesPath, 'template.json');
		if (!fs.existsSync(tempPath)) {
			fs.writeFileSync(tempPath, JSON.stringify(PackMeta));
			return PackMeta;
		}
		return JSON.parse(fs.readFileSync(tempPath, 'utf-8'));
	}

	writeTemplate(val: Record<string, string>) {
		const tempPath = Path.resolve(TemplatesPath, 'template.json');
		fs.writeFileSync(tempPath, JSON.stringify(val));
	}

	async checkVersion() {
		setPackMeta(this.readTemplate());
		const get = (key: string) => t('confirmation.' + key);
		try {
			const resources = await fetchResourceReleases(true);
			this.remoteResources = new Map(resources.map((item) => [item.key, item]));
			this.mergeRows();
			const updates = resources.filter((item) => {
				const local = PackMeta[item.key];
				return local !== undefined && this.compareVersions(item.version, local) > 0;
			});
			if (updates.length > 0) {
				const message = updates
					.map((item) => `${item.key} v${PackMeta[item.key]} -> v${item.version}`)
					.join('\n');
				Window.confirm!({ message }, [{ label: get('yes') }]);
			}
		} catch (error: unknown) {
			console.warn('checkVersion failed:', error);
		}
	}

	/** 行模型初值 */
	private blankRow(key: string): ResourceRow {
		const sizeLabel = t('confirmation.resource-size-label') || '大小';
		return {
			key,
			value: key.replace(/[.]/g, '_'),
			version: '',
			installed: false,
			hasTemp: false,
			sizeText: `${sizeLabel}: ${t('confirmation.resource-size-unknown') || '未知'}`,
			speedText: t('confirmation.resource-speed') || '速度: 0 KB/s',
			progress: 0,
			phase: 'idle'
		};
	}

	/** 按模板目录状态刷新「已安装 / 版本 / 删除可用」，并清理遗留 zip。 */
	refreshRow(row: ResourceRow): void {
		setNoResourceObj(isNoResource());
		const targetPath = Path.resolve(TemplatesPath, row.key);
		const installed = fs.existsSync(targetPath);
		const localVersion = PackMeta[row.key] ?? '';
		const remote = this.remoteResources.get(row.key);
		const updateAvailable =
			remote !== undefined &&
			(!installed || this.compareVersions(remote.version, localVersion || '0') > 0);
		const sizeLabel = t('confirmation.resource-size-label') || '大小';
		getResourceStore().patchRow(row.key, {
			installed,
			hasTemp: fs.existsSync(`${targetPath}_pack.zip`),
			version: localVersion ? `v${localVersion}` : '',
			remoteVersion: remote ? `v${remote.version}` : '',
			updateAvailable,
			sizeText: remote
				? `${sizeLabel}: ${this.formatFileSize(remote.size)}`
				: `${sizeLabel}: ${t('confirmation.resource-size-unknown') || '未知'}`
		});
		if (row.phase === 'idle' && fs.existsSync(`${targetPath}_pack.zip`)) {
			void fs.unlink(`${targetPath}_pack.zip`);
		}
	}

	download(key: string): void {
		const store = getResourceStore();
		const row = store.rows.find((item) => item.key === key);
		if (!row || row.phase !== 'idle') return;
		const remote = this.remoteResources.get(key);
		if (!remote) {
			const get = (item: string) => t('confirmation.' + item);
			Window.confirm!({ message: get('resource-not-found') }, [{ label: get('yes') }]);
			return;
		}
		void this.runDownload(key, remote);
	}

	private async runDownload(key: string, remote: RemoteResource): Promise<void> {
		const store = getResourceStore();
		const get = (item: string) => t('confirmation.' + item);
		const targetZip = Path.resolve(TemplatesPath, `${key}_pack.zip`);
		const outputDir = Path.resolve(TemplatesPath, key);
		store.patchRow(key, {
			phase: 'downloading',
			progress: 0,
			speedText: t('confirmation.resource-speed') || '速度: 0 KB/s'
		});
		this._speedMarks.set(key, { loaded: 0, time: Date.now() });

		try {
			const downloadOnce = (url: string) =>
				Net.downloadFileWithProgress({
					url,
					outputPath: targetZip,
					onCancelToken: (cancel: () => void) => {
						this._cancels.set(key, cancel);
					},
					onProgress: (progressEvent: unknown) => {
						const current = store.rows.find((item) => item.key === key);
						if (!current || current.phase !== 'downloading') return;

						const ev = progressEvent as { loaded: number; total: number };
						const total = ev.total > 0 ? ev.total : ev.loaded || 1;
						const percent = Math.min(100, Math.round((ev.loaded / total) * 100));
						store.patchRow(key, { progress: percent });

						const mark = this._speedMarks.get(key) ?? { loaded: 0, time: Date.now() };
						const now = Date.now();
						const timeDiff = (now - mark.time) / 1000;
						const loadedDiff = ev.loaded - mark.loaded;

						if (timeDiff > 0.5) {
							const speed = loadedDiff / timeDiff;
							let speedText: string;

							if (speed < 1024) {
								speedText = `${speed.toFixed(0)} B/s`;
							} else if (speed < 1024 * 1024) {
								speedText = `${(speed / 1024).toFixed(2)} KB/s`;
							} else {
								speedText = `${(speed / 1024 / 1024).toFixed(2)} MB/s`;
							}

							const speedLabel = t('confirmation.resource-speed-label') || '速度';
							store.patchRow(key, { speedText: `${speedLabel}: ${speedText}` });
							this._speedMarks.set(key, { loaded: ev.loaded, time: now });
						}
					}
				});

			const urls = this.downloadUrls(remote.url);
			const expected = await this.resolveSha256(remote);
			let lastError: unknown = null;
			for (const url of urls) {
				try {
					this._speedMarks.set(key, { loaded: 0, time: Date.now() });
					// oxlint-disable-next-line no-await-in-loop
					await downloadOnce(url);
					if (expected) {
						// oxlint-disable-next-line no-await-in-loop
						const actual = await sha256Hex(new Uint8Array(fs.readFileSync(targetZip)));
						if (actual !== expected) throw new Error(`资源校验失败：${key}`);
					}
					lastError = null;
					break;
				} catch (error: unknown) {
					if (Net.isCancel(error)) throw error;
					lastError = error;
					store.patchRow(key, { progress: 0 });
				}
			}
			if (lastError) throw lastError;

			const embeddedText = await readZipEntry(targetZip, 'resource.json');
			let compat = { install: true, message: '' };
			if (embeddedText) {
				try {
					const meta = JSON.parse(embeddedText) as { minEditorVersion?: string };
					compat = this.resolveCompatibility(meta?.minEditorVersion);
				} catch {
					compat = { install: true, message: '' };
				}
			}
			if (!compat.install) throw new Error(compat.message);
			if (compat.message)
				Window.confirm!({ message: compat.message }, [{ label: get('yes') }]);

			store.patchRow(key, { phase: 'decompressing', progress: 0 });
			await unzipWithProgress({
				zipPath: targetZip,
				outputDir,
				onProgress: (percent: number) => {
					store.patchRow(key, { progress: percent });
				}
			});
			fs.rmSync(Path.resolve(outputDir, 'resource.json'), { force: true });

			const template = this.readTemplate();
			template[key] = remote.version;
			this.writeTemplate(template);
			setPackMeta(this.readTemplate());
			setNoResourceObj(isNoResource());
			store.patchRow(key, { phase: 'idle' });
			const updated = store.rows.find((item) => item.key === key);
			if (updated) this.refreshRow(updated);
		} catch (error: unknown) {
			store.patchRow(key, { phase: 'idle' });
			if (!Net.isCancel(error)) {
				Window.confirm!({ message: (error as Error).message }, [{ label: get('yes') }]);
			}
		} finally {
			this._cancels.delete(key);
			this._speedMarks.delete(key);
		}
	}
	async installLocal(paths: string[]): Promise<void> {
		const store = getResourceStore();
		const errors: string[] = [];
		const warnings: string[] = [];
		const installed: string[] = [];
		const manifests = new Map<string, LocalResourceManifest>();
		const zips: string[] = [];

		for (const filePath of paths) {
			const basename = Path.basename(filePath);
			if (basename.toLowerCase().endsWith('.json')) {
				const manifest = readLocalManifest(filePath);
				if (manifest) manifests.set(basename, manifest);
			} else if (basename.toLowerCase().endsWith('.zip')) {
				zips.push(filePath);
			}
		}

		for (const zipPath of zips) {
			const basename = Path.basename(zipPath);
			const inferred = inferLocalZip(basename);
			const siblingName = inferred?.key.startsWith('electron-')
				? `manifest-${inferred.key.replace(/^electron-/, '')}.json`
				: basename.replace(/\.zip$/i, '.json');
			const siblingPath = Path.resolve(Path.dirname(zipPath), siblingName);
			// oxlint-disable-next-line no-await-in-loop
			const embeddedText = await readZipEntry(zipPath, 'resource.json');
			let embedded: LocalResourceManifest | null = null;
			if (embeddedText) {
				try {
					embedded = JSON.parse(embeddedText) as LocalResourceManifest;
				} catch {
					embedded = null;
				}
			}
			const manifest =
				embedded ??
				manifests.get(siblingName) ??
				manifests.get(basename) ??
				(fs.existsSync(siblingPath) ? readLocalManifest(siblingPath) : null) ??
				[...manifests.values()].find(
					(item) => item.file === basename || item.name === inferred?.key
				) ??
				null;
			const key = manifest?.path ?? manifest?.name ?? inferred?.key ?? '';
			const version =
				manifest?.version ??
				inferred?.version ??
				this.remoteResources.get(key)?.version ??
				'';
			if (!key || !safeResourceKey(key)) {
				errors.push(`${basename}: ${t('confirmation.resource-local-invalid')}`);
				continue;
			}
			if (!isValidSemver(version)) {
				errors.push(`${basename}: ${t('confirmation.resource-local-version')}`);
				continue;
			}
			const compat = this.resolveCompatibility(manifest?.minEditorVersion);
			if (!compat.install) {
				errors.push(`${basename}: ${compat.message}`);
				continue;
			}
			if (compat.message) warnings.push(`${basename}: ${compat.message}`);

			const targetDir = Path.resolve(TemplatesPath, key);
			const tempDir = Path.resolve(TemplatesPath, `.${key}.installing`);
			this.ensureRow(key, store);
			store.patchRow(key, { phase: 'decompressing', progress: 0, speedText: '' });
			try {
				if (manifest?.sha256) {
					// oxlint-disable-next-line no-await-in-loop
					const actual = await sha256Hex(new Uint8Array(fs.readFileSync(zipPath)));
					if (actual !== manifest.sha256) throw new Error('资源校验失败');
				}
				fs.rmSync(tempDir, { recursive: true, force: true });
				fs.mkdirSync(tempDir, { recursive: true });
				// oxlint-disable-next-line no-await-in-loop
				await unzipWithProgress({
					zipPath,
					outputDir: tempDir,
					onProgress: (percent: number) => {
						store.patchRow(key, { progress: percent });
					}
				});
				fs.rmSync(targetDir, { recursive: true, force: true });
				fs.moveSync(tempDir, targetDir);
				fs.rmSync(Path.resolve(targetDir, 'resource.json'), { force: true });
				const template = this.readTemplate();
				template[key] = version;
				this.writeTemplate(template);
				setPackMeta(this.readTemplate());
				setNoResourceObj(isNoResource());
				store.patchRow(key, { phase: 'idle', progress: 100 });
				const row = store.rows.find((item) => item.key === key);
				if (row) this.refreshRow(row);
				installed.push(`${key} v${version}`);
			} catch (error: unknown) {
				store.patchRow(key, { phase: 'idle', progress: 0 });
				errors.push(`${basename}: ${(error as Error)?.message ?? String(error)}`);
			} finally {
				fs.rmSync(tempDir, { recursive: true, force: true });
			}
		}

		const notices = [
			...installed.map((item) => `${t('confirmation.resource-local-installed')}: ${item}`),
			...warnings,
			...errors
		];
		if (notices.length > 0) {
			Window.confirm!({ message: notices.join('\n') }, [
				{ label: t('confirmation.resource-local-failed') }
			]);
		}
	}

	private resolveCompatibility(minEditorVersion: unknown): { install: boolean; message: string } {
		const { compatible, required } = checkMinEditorVersion(minEditorVersion, editorVersion);
		if (compatible) return { install: true, message: '' };
		const detail = t('confirmation.resource-incompatible', {
			version: required,
			current: editorVersion
		});
		if (SettingConfig.config?.other?.rejectIncompatibleResource === true) {
			return {
				install: false,
				message: t('confirmation.resource-incompatible-rejected', { detail })
			};
		}
		return {
			install: true,
			message: t('confirmation.resource-incompatible-warning', { detail })
		};
	}

	private ensureRow(key: string, store = getResourceStore()): void {
		if (store.rows.some((item) => item.key === key)) return;
		store.setRows([...store.rows, this.blankRow(key)]);
	}

	/** 行内「暂停」按钮 */
	pause(key: string): void {
		const store = getResourceStore();
		const row = store.rows.find((item) => item.key === key);
		if (!row || row.phase !== 'downloading') return;

		this._cancels.get(key)?.();
		this._cancels.delete(key);
		this._speedMarks.delete(key);
		store.patchRow(key, { phase: 'idle' });
	}

	/** 行内「删除」按钮 */
	remove(key: string): void {
		const tempPath = Path.resolve(TemplatesPath, key);
		const tempZip = Path.resolve(TemplatesPath, `${key}_pack.zip`);
		try {
			if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { recursive: true, force: true });
			if (fs.existsSync(tempZip)) fs.rmSync(tempZip, { force: true });
		} catch (error: unknown) {
			Window.confirm!({ message: (error as Error)?.message ?? String(error) }, [
				{ label: t('confirmation.resource-local-failed') }
			]);
			return;
		}
		const template = this.readTemplate();
		if (key in template) {
			delete template[key];
			this.writeTemplate(template);
		}
		setPackMeta(this.readTemplate());
		setNoResourceObj(isNoResource());
		const row = getResourceStore().rows.find((item) => item.key === key);
		if (row) this.refreshRow(row);
	}
	load() {
		setPackMeta(this.readTemplate());
		setNoResourceObj(isNoResource());
		this.mergeRows();
	}

	async open() {
		Window.open!('resource');
		this.load();
		void this.refreshRemote();
	}
})();
