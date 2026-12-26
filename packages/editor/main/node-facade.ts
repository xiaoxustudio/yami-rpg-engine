import { contextBridge, shell, webFrame } from 'electron';
import nodeFs from 'node:fs';
import type { Dirent, Stats } from 'node:fs';
import nodeOs from 'node:os';
import nodePath from 'node:path';
import nodeUrl from 'node:url';

const wrapStats = (stats: Stats) => ({
	size: stats.size,
	mtimeMs: stats.mtimeMs,
	mtime: stats.mtime,
	birthtimeMs: stats.birthtimeMs,
	ino: stats.ino,
	isFile: () => stats.isFile(),
	isDirectory: () => stats.isDirectory(),
	isSymbolicLink: () => stats.isSymbolicLink()
});

const wrapDirent = (entry: Dirent) => ({
	name: entry.name,
	isFile: () => entry.isFile(),
	isDirectory: () => entry.isDirectory(),
	isSymbolicLink: () => entry.isSymbolicLink()
});

const encodingOf = (options: unknown): string | null => {
	if (typeof options === 'string') return options;
	if (options && typeof options === 'object' && 'encoding' in options) {
		const encoding = (options as { encoding?: unknown }).encoding;
		return typeof encoding === 'string' ? encoding : null;
	}
	return null;
};

const readFileSync = (filePath: string, options?: unknown): string | Uint8Array => {
	if (encodingOf(options)) return nodeFs.readFileSync(filePath, options as never);
	return new Uint8Array(nodeFs.readFileSync(filePath));
};

const readFile = async (filePath: string, options?: unknown): Promise<string | Uint8Array> => {
	if (encodingOf(options)) return nodeFs.promises.readFile(filePath, options as never);
	return new Uint8Array(await nodeFs.promises.readFile(filePath));
};

const readdirSync = (
	dir: string,
	options?: unknown
): string[] | ReturnType<typeof wrapDirent>[] => {
	if (
		options &&
		typeof options === 'object' &&
		(options as { withFileTypes?: boolean }).withFileTypes
	) {
		return nodeFs.readdirSync(dir, { withFileTypes: true }).map(wrapDirent);
	}
	return nodeFs.readdirSync(dir, options as never);
};

const readdir = async (
	dir: string,
	options?: unknown
): Promise<string[] | ReturnType<typeof wrapDirent>[]> => {
	if (
		options &&
		typeof options === 'object' &&
		(options as { withFileTypes?: boolean }).withFileTypes
	) {
		return (await nodeFs.promises.readdir(dir, { withFileTypes: true })).map(wrapDirent);
	}
	return await nodeFs.promises.readdir(dir, options as never);
};

const statSync = (filePath: string): ReturnType<typeof wrapStats> =>
	wrapStats(nodeFs.statSync(filePath));

const stat = async (filePath: string): Promise<ReturnType<typeof wrapStats>> =>
	wrapStats(await nodeFs.promises.stat(filePath));

const moveSync = (source: string, destination: string): void => {
	try {
		nodeFs.renameSync(source, destination);
	} catch {
		nodeFs.cpSync(source, destination, { recursive: true });
		nodeFs.rmSync(source, { recursive: true, force: true });
	}
};

export const fsFacade = {
	existsSync: (filePath: string) => nodeFs.existsSync(filePath),
	mkdirSync: (dir: string, options?: unknown) => nodeFs.mkdirSync(dir, options as never),
	mkdir: async (dir: string, options?: unknown) =>
		await nodeFs.promises.mkdir(dir, options as never),
	readFileSync,
	readFile,
	writeFileSync: (filePath: string, data: string | Uint8Array, options?: unknown) =>
		nodeFs.writeFileSync(filePath, data, options as never),
	writeFile: async (filePath: string, data: string | Uint8Array, options?: unknown) =>
		await nodeFs.promises.writeFile(filePath, data, options as never),
	readdirSync,
	readdir,
	statSync,
	stat,
	rmSync: (target: string, options?: unknown) => nodeFs.rmSync(target, options as never),
	rm: async (target: string, options?: unknown) =>
		await nodeFs.promises.rm(target, options as never),
	unlink: async (target: string) => await nodeFs.promises.unlink(target),
	unlinkSync: (target: string) => nodeFs.unlinkSync(target),
	copyFile: async (source: string, destination: string) =>
		await nodeFs.promises.copyFile(source, destination),
	copyFileSync: (source: string, destination: string) => nodeFs.copyFileSync(source, destination),
	rename: async (source: string, destination: string) =>
		await nodeFs.promises.rename(source, destination),
	renameSync: (source: string, destination: string) => nodeFs.renameSync(source, destination),
	cpSync: (source: string, destination: string, options?: unknown) =>
		nodeFs.cpSync(source, destination, options as never),
	mkdtempSync: (prefix: string) => nodeFs.mkdtempSync(prefix),
	ensureDirSync: (dir: string) => nodeFs.mkdirSync(dir, { recursive: true }),
	moveSync,
	promises: {
		mkdir: async (dir: string, options?: unknown) =>
			await nodeFs.promises.mkdir(dir, options as never),
		readFile,
		writeFile: async (filePath: string, data: string | Uint8Array, options?: unknown) =>
			await nodeFs.promises.writeFile(filePath, data, options as never),
		readdir,
		stat,
		rm: async (target: string, options?: unknown) =>
			await nodeFs.promises.rm(target, options as never),
		unlink: async (target: string) => await nodeFs.promises.unlink(target),
		rename: async (source: string, destination: string) =>
			await nodeFs.promises.rename(source, destination),
		copyFile: async (source: string, destination: string) =>
			await nodeFs.promises.copyFile(source, destination)
	}
};

export const pathFacade = nodePath;

const osFacade = {
	homedir: () => nodeOs.homedir(),
	platform: () => nodeOs.platform(),
	tmpdir: () => nodeOs.tmpdir(),
	hostname: () => nodeOs.hostname(),
	EOL: nodeOs.EOL
};

const urlFacade = {
	fileURLToPath: (url: string) => nodeUrl.fileURLToPath(url),
	pathToFileURL: (filePath: string) => nodeUrl.pathToFileURL(filePath).href
};
const electronFacade = {
	shell: {
		openExternal: (url: string) => {
			if (/^(?:https?:\/\/|mailto:)/i.test(url)) void shell.openExternal(url);
		}
	},
	webFrame: {
		getZoomFactor: () => webFrame.getZoomFactor(),
		setZoomFactor: (factor: number) => webFrame.setZoomFactor(factor)
	}
};

const modules: Record<string, unknown> = {
	fs: fsFacade,
	'fs-extra': fsFacade,
	path: nodePath,
	os: osFacade,
	url: urlFacade,
	electron: electronFacade
};

const nodeRequire = (moduleId: string): unknown => {
	const key = moduleId.startsWith('node:') ? moduleId.slice(5) : moduleId;
	const value = modules[key];
	if (!value) throw new Error(`[yami] module "${moduleId}" is not available in the renderer`);
	return value;
};

const processFacade = {
	platform: process.platform,
	versions: {
		electron: process.versions.electron,
		chrome: process.versions.chrome,
		node: process.versions.node,
		v8: process.versions.v8
	},
	argv: [...process.argv],
	cwd: () => process.cwd()
};

export function installNodeFacade(): void {
	if (process.contextIsolated) {
		contextBridge.exposeInMainWorld('__nodeRequire', nodeRequire);
		contextBridge.exposeInMainWorld('process', processFacade);
	} else {
		window.__nodeRequire = nodeRequire;
	}
}
