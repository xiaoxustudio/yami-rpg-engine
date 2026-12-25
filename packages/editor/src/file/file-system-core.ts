import { shell } from 'electron';
import nodeFs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { YamiIpc } from '@app/services/ipc/bridge.ts';
import { Path } from '@app/utils/config';
import { append, remove } from '@app/utils/array';
import { Data } from '@app/data/data-object.ts';
import type { FileMeta } from '@app/data/metadata-manifest.ts';
import { FS, FSP } from '@app/services/file-system/fs-bridge.ts';
import { filterGUID, parseFileSize, parseGUID } from '@app/services/file-system/path-utils.ts';
import { getLazyWindow } from '@app/tools/window-registry';
import { Cursor } from '@app/composables/usePointerObjectWindow';

const loadCluster = () => import('@app/tools/window-cluster');
const Scene = getLazyWindow('scene', () => loadCluster().then((m) => m.Scene));
const UI = getLazyWindow('ui', () => import('@app/engine/ui/ui-singleton.ts').then((m) => m.UI));
const Animation = getLazyWindow('animation', () => loadCluster().then((m) => m.Animation));
const Particle = getLazyWindow('particle', () => loadCluster().then((m) => m.Particle));
const Log = getLazyWindow('log', () => loadCluster().then((m) => m.Log));

/** `File.get` 的加载描述：`path` / `guid` / `local` 三选一，`type` 决定解析方式 */
export interface FileDescriptor {
	path?: string | null;
	guid?: string | null;
	local?: string | null;
	type: string;
}

/** 系统对话框入参（透传给主进程，形状与 Electron `dialog` 一致） */
export interface FileDialogOptions {
	defaultPath?: string;
	filters?: { name: string; extensions: string[] }[];
	properties?: string[];
}

/**
 * `File.get` 的按类型重载：`type` 是字面量时直接得到解析后的类型；
 * 描述子来自变量（类型被放宽）时退到泛型分支，调用点按需写 `File.get!<T>(…)`。
 */
export type FileGet = {
	(descriptor: FileDescriptor & { type: 'image' }): Promise<HTMLImageElement>;
	(descriptor: FileDescriptor & { type: 'arraybuffer' }): Promise<ArrayBuffer>;
	(descriptor: FileDescriptor & { type: 'text' }): Promise<string>;
	<T = unknown>(descriptor: FileDescriptor): Promise<T>;
};

/**
 * 文件系统门面 `File`。
 *
 * 实现由本模块在加载时逐个挂上（`File.get = function …`），测试也会替换其中某几个成员，
 * 所以**每个成员都可能是 `null`**，调用点用 `!` / `?.` 表达「此时代码已就绪」。
 * 签名全部按实现推导：`get` 按 `type` 解析成图片 / 文本 / JSON / ArrayBuffer，
 * 因此是泛型（默认 `unknown`，调用点按需写明；`then` 回调参数由方法双变检查放行）。
 */
export interface FileSystemCore {
	root: string;
	promises: Record<string, Promise<HTMLImageElement>>;
	get: FileGet | null;
	getPath: ((guid: string) => string) | null;
	parseMetaName: ((meta: { path: string }) => string) | null;
	save: ((hint?: boolean) => Promise<unknown>) | null;
	saveFile: ((meta: FileMeta) => Promise<unknown>) | null;
	planToSave: ((meta: unknown) => boolean) | null;
	cancelSave: ((meta: unknown) => boolean) | null;
	parseFileSize: ((size: number) => string) | null;
	getFileName:
		| ((dir: string, base: string, ext?: string) => { path: string; route: string })
		| null;
	getImageResolution: ((path: string) => Promise<{ width: number; height: number }>) | null;
	openPath: ((path: string) => void) | null;
	openURL: ((url: string) => void) | null;
	showInExplorer: ((path: string) => void) | null;
	showOpenDialog: ((options: FileDialogOptions) => Promise<unknown>) | null;
	showSaveDialog: ((options: FileDialogOptions) => Promise<unknown>) | null;
	path: ((relativePath: string) => string) | null;
	parseGUID: ((filename: string) => string) | null;
	filterGUID: ((filename: string) => string) | null;
	updateRoot: ((this: FileSystemCore, path: string) => void) | null;
	route: ((relativePath: string) => string) | null;
}

export const File: FileSystemCore = {
	root: '',
	promises: {},
	get: null,
	getPath: null,
	parseMetaName: null,
	save: null,
	saveFile: null,
	planToSave: null,
	cancelSave: null,
	parseFileSize: null,
	getFileName: null,
	getImageResolution: null,
	openPath: null,
	openURL: null,
	showInExplorer: null,
	showOpenDialog: null,
	showSaveDialog: null,
	path: null,
	parseGUID: null,
	filterGUID: null,
	updateRoot: null,
	route: null
};

function getFallbackRoot(): string {
	if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
		return typeof process !== 'undefined' && typeof process.cwd === 'function'
			? Path.resolve(process.cwd(), 'Project')
			: '';
	}
	return typeof fileURLToPath === 'function' ? Path.dirname(fileURLToPath(document.baseURI)) : '';
}

File.get = function (this: FileSystemCore, descriptor: FileDescriptor) {
	let path: string | undefined;
	if (descriptor.path) {
		path = File.path!(descriptor.path);
	} else if (descriptor.guid) {
		path = File.path!(this.getPath!(descriptor.guid));
	} else if (descriptor.local) {
		const localPath = String(descriptor.local);
		path = /^[A-Za-z]:[\\/]/.test(localPath)
			? localPath
			: getFallbackRoot() + '/' + localPath.replace(/^[\\/]+/, '');
	} else {
		Log.throw!(new Error('Invalid parameter'));
	}
	const type = descriptor.type;
	switch (type) {
		case 'image': {
			if (descriptor.guid) {
				const meta = Data.manifest.guidMap[descriptor.guid];
				if (meta) path += `?ver=${meta.mtimeMs}`;
			}
			const promises = this.promises;
			return (
				promises[path!] ||
				(promises[path!] = new Promise((resolve) => {
					const image = new Image();
					(image as HTMLImageElement & { guid?: string }).guid = descriptor.guid ?? '';
					image.onload = () => {
						delete promises[path!];
						image.onload = null;
						image.onerror = null;
						resolve(image);
					};
					image.onerror = () => {
						delete promises[path!];
						image.onload = null;
						image.onerror = null;
						image.src = '';
						resolve(image);
					};
					image.src = File.route!(path!);
				}))
			);
		}
		default:
			return new Promise((resolve, reject) => {
				try {
					const fs = nodeFs;
					if (typeof fs.readFileSync !== 'function') {
						resolve(type === 'json' ? {} : '');
						return;
					}
					const cleanPath = path!.replace(/\?ver=[\d.]+$/, '');
					const absPath = /^[A-Za-z]:[\\/]|^[/\\]/.test(cleanPath)
						? cleanPath
						: typeof Path.resolve === 'function'
							? Path.resolve(this.root || getFallbackRoot(), cleanPath)
							: cleanPath;
					if (type === 'arraybuffer') {
						const buffer = fs.readFileSync(absPath);
						resolve(
							buffer.buffer.slice(
								buffer.byteOffset,
								buffer.byteOffset + buffer.byteLength
							)
						);
					} else {
						const content = fs.readFileSync(absPath, 'utf-8');
						if (type === 'json') {
							try {
								resolve(JSON.parse(content));
							} catch (_parseError) {
								resolve({ code: content });
							}
						} else {
							resolve(content);
						}
					}
				} catch (_error: unknown) {
					reject(new URIError(path));
				}
			});
	}
} as FileGet;

File.getPath = function (guid: string): string {
	return Data.manifest.guidMap[guid]?.path ?? '';
};

File.save = function (hint = true): Promise<unknown> {
	void Data.saveManifest();

	const { guidMap, changes } = Data.manifest;
	for (const meta of changes) {
		if (guidMap[meta.guid] === meta) {
			void File.saveFile!(meta);
		}
	}
	if (changes.length !== 0) {
		changes.length = 0;
	}

	if (hint) {
		Cursor.open('cursor-wait');
		setTimeout(() => {
			Cursor.close('cursor-wait');
		}, 100);
	}

	return YamiIpc.invoke.waitWriteFile();
};

File.saveFile = function (meta: FileMeta) {
	// 懒加载窗口的 `meta` 是各自的 `{ guid, path } & …` 形状，与 `FileMeta` 只在运行期同一；
	// 按 `unknown` 比较即可（switch 只做身份判定，不做类型推理）。
	switch (meta as unknown) {
		case Scene.meta:
			Scene.save!();
			break;
		case UI.meta:
			UI.save!();
			break;
		case Animation.meta:
			Animation.save();
			break;
		case Particle.meta:
			Particle.save!();
			break;
		case Data.manifest.project.variables:
			Data.generateVariableEnumScript();
			break;
	}
	let text;
	const data = meta.dataMap?.[meta.guid];
	switch (typeof data) {
		case 'object':
			meta.tryFixGuid?.(data as Record<string, unknown>);
			text = JSON.stringify(data, null, 2);
			break;
		default:
			return Promise.resolve();
	}
	const path = meta.path;
	const route = File.path!(path);
	return FSP.writeFile(route, text, true)
		.then(() => {})
		.catch((error: unknown) => {
			console.warn(error);
		});
};

File.planToSave = function (meta: unknown) {
	if (meta instanceof Object) {
		// 队列只按「对象身份」保存（`changes` 里既有文件 meta 也有 project 级 meta），不读字段
		const appended = append(Data.manifest.changes, meta as unknown as FileMeta);
		if (typeof window !== 'undefined') {
			window.dispatchEvent(new Event('resourcechange'));
		}
		return appended;
	} else {
		throw new Error('Invalid file meta');
	}
};

File.cancelSave = function (meta: unknown) {
	return remove(Data.manifest.changes, meta as unknown as FileMeta);
};

File.parseFileSize = parseFileSize;

File.getFileName = (function IIFE() {
	const struct = { path: '', route: '' };
	return function (dir: string, base: string, ext = '') {
		let path = `${dir}/${base}${ext}`;
		let route = File.path!(path);
		if (FS.existsSync(route)) {
			// oxlint-disable-next-line no-constant-condition
			for (let i = 1; true; i++) {
				path = `${dir}/${base} ${i}${ext}`;
				route = File.path!(path);
				if (!FS.existsSync(route)) {
					break;
				}
			}
		}
		struct.path = path;
		struct.route = route;
		return struct;
	};
})();

File.getImageResolution = (function IIFE() {
	const promises: Record<string, Promise<{ width: number; height: number }>> = {};
	const resolution = { width: 0, height: 0 };
	return function (path: string) {
		let promise = promises[path];
		if (promise === undefined) {
			promise = promises[path] = new Promise((resolve, reject) => {
				const image = new Image();
				image.src = File.route!(path);
				const intervalIndex = setInterval(() => {
					if (image.naturalWidth !== 0) {
						resolution.width = image.naturalWidth;
						resolution.height = image.naturalHeight;
						delete promises[path];
						clearInterval(intervalIndex);
						resolve(resolution);
						image.src = '';
					} else if (image.complete) {
						delete promises[path];
						clearInterval(intervalIndex);
						reject(new URIError('Image load failed.'));
					}
				});
			});
		}
		return promise;
	};
})();

File.openPath = function (path: string): void {
	YamiIpc.send.openPath(path);
};

File.openURL = function (url: string): void {
	if (url) {
		void shell.openExternal(url);
	}
};

File.showInExplorer = function (path: string): void {
	YamiIpc.send.showItemInFolder(path);
};

File.showOpenDialog = function (options: FileDialogOptions): Promise<unknown> {
	return YamiIpc.invoke.showOpenDialog(options);
};

File.showSaveDialog = function (options: FileDialogOptions): Promise<unknown> {
	return YamiIpc.invoke.showSaveDialog(options);
};

File.parseMetaName = function (meta: { path: string }) {
	const alias = File.filterGUID!(meta.path);
	const extname = Path.extname(alias);
	return Path.basename(alias, extname);
};

File.parseGUID = parseGUID;
File.filterGUID = filterGUID;

File.updateRoot = function (this: FileSystemCore, path: string): void {
	const index = path.lastIndexOf('/');
	this.root = path.slice(0, index + 1);
};

File.path = function (this: FileSystemCore, relativePath: string): string {
	const isAbsolute = /^[A-Za-z]:[\\/]/.test(relativePath);
	if (isAbsolute) return relativePath;
	const base = this.root || getFallbackRoot();
	return base.replace(/[\\/]+$/, '') + '/' + relativePath;
};

File.route = function (this: FileSystemCore, relativePath: string): string {
	const isAbsolute = /^[A-Za-z]:[\\/]/.test(relativePath);
	const base = (this.root || getFallbackRoot()).replace(/[\\/]+$/, '');
	const route = (isAbsolute ? relativePath : base + '/' + relativePath).replace(
		/[\\/]{2,}/g,
		'/'
	);
	if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
		return `/local-file/?path=${route.replace(/\?ver=([\d.]+)$/, '#ver=$1')}`;
	}
	return route;
};
