import { contextBridge, ipcRenderer, webFrame } from 'electron';
import { fsFacade, pathFacade } from './node-facade.ts';

const projectRoot =
	process.argv
		.find((arg) => arg.startsWith('--yami-project='))
		?.slice('--yami-project='.length) ?? '';
const debug = process.argv.includes('--debug-mode');
const allowedRoots = (() => {
	const raw = process.argv
		.find((arg) => arg.startsWith('--yami-allowed-roots='))
		?.slice('--yami-allowed-roots='.length);
	if (raw) {
		try {
			const parsed = JSON.parse(raw) as unknown;
			if (Array.isArray(parsed)) {
				return parsed
					.filter(
						(entry): entry is string => typeof entry === 'string' && entry.length > 0
					)
					.map((entry) => pathFacade.resolve(entry));
			}
		} catch {
			return projectRoot ? [pathFacade.resolve(projectRoot)] : [];
		}
	}
	return projectRoot ? [pathFacade.resolve(projectRoot)] : [];
})();

const insideRoots = (target: string): boolean => {
	const resolved = pathFacade.resolve(target);
	return allowedRoots.some(
		(root) => resolved === root || resolved.startsWith(`${root}${pathFacade.sep}`)
	);
};

const guardPath = (target: unknown): string => {
	if (typeof target !== 'string' || target.length === 0) {
		throw new TypeError('[yami] invalid file path');
	}
	if (!insideRoots(target)) {
		throw new Error(`[yami] path is outside allowed roots: ${target}`);
	}
	return target;
};

const guardPair = (source: unknown, destination: unknown): [string, string] => [
	guardPath(source),
	guardPath(destination)
];

const guardedFs = {
	...fsFacade,
	existsSync: (target: unknown) => {
		if (typeof target !== 'string' || !insideRoots(target)) return false;
		return fsFacade.existsSync(target);
	},
	mkdirSync: (target: unknown, options?: unknown) =>
		fsFacade.mkdirSync(guardPath(target), options),
	mkdir: async (target: unknown, options?: unknown) =>
		await fsFacade.mkdir(guardPath(target), options),
	readFileSync: (target: unknown, options?: unknown) =>
		fsFacade.readFileSync(guardPath(target), options),
	readFile: async (target: unknown, options?: unknown) =>
		await fsFacade.readFile(guardPath(target), options),
	writeFileSync: (target: unknown, data: string | Uint8Array, options?: unknown) =>
		fsFacade.writeFileSync(guardPath(target), data, options),
	writeFile: async (target: unknown, data: string | Uint8Array, options?: unknown) =>
		await fsFacade.writeFile(guardPath(target), data, options),
	readdirSync: (target: unknown, options?: unknown) =>
		fsFacade.readdirSync(guardPath(target), options),
	readdir: async (target: unknown, options?: unknown) =>
		await fsFacade.readdir(guardPath(target), options),
	statSync: (target: unknown) => fsFacade.statSync(guardPath(target)),
	stat: async (target: unknown) => await fsFacade.stat(guardPath(target)),
	rmSync: (target: unknown, options?: unknown) => fsFacade.rmSync(guardPath(target), options),
	rm: async (target: unknown, options?: unknown) => await fsFacade.rm(guardPath(target), options),
	unlink: async (target: unknown) => await fsFacade.unlink(guardPath(target)),
	unlinkSync: (target: unknown) => fsFacade.unlinkSync(guardPath(target)),
	copyFile: async (source: unknown, destination: unknown) => {
		const [from, to] = guardPair(source, destination);
		return await fsFacade.copyFile(from, to);
	},
	copyFileSync: (source: unknown, destination: unknown) => {
		const [from, to] = guardPair(source, destination);
		return fsFacade.copyFileSync(from, to);
	},
	rename: async (source: unknown, destination: unknown) => {
		const [from, to] = guardPair(source, destination);
		return await fsFacade.rename(from, to);
	},
	renameSync: (source: unknown, destination: unknown) => {
		const [from, to] = guardPair(source, destination);
		return fsFacade.renameSync(from, to);
	},
	cpSync: (source: unknown, destination: unknown, options?: unknown) => {
		const [from, to] = guardPair(source, destination);
		return fsFacade.cpSync(from, to, options);
	},
	mkdtempSync: (prefix: unknown) => fsFacade.mkdtempSync(guardPath(prefix)),
	ensureDirSync: (target: unknown) => fsFacade.ensureDirSync(guardPath(target)),
	moveSync: (source: unknown, destination: unknown) => {
		const [from, to] = guardPair(source, destination);
		return fsFacade.moveSync(from, to);
	},
	promises: {
		...fsFacade.promises,
		mkdir: async (target: unknown, options?: unknown) =>
			await fsFacade.promises.mkdir(guardPath(target), options),
		readFile: async (target: unknown, options?: unknown) =>
			await fsFacade.promises.readFile(guardPath(target), options),
		writeFile: async (target: unknown, data: string | Uint8Array, options?: unknown) =>
			await fsFacade.promises.writeFile(guardPath(target), data, options),
		readdir: async (target: unknown, options?: unknown) =>
			await fsFacade.promises.readdir(guardPath(target), options),
		stat: async (target: unknown) => await fsFacade.promises.stat(guardPath(target)),
		rm: async (target: unknown, options?: unknown) =>
			await fsFacade.promises.rm(guardPath(target), options),
		unlink: async (target: unknown) => await fsFacade.promises.unlink(guardPath(target)),
		rename: async (source: unknown, destination: unknown) => {
			const [from, to] = guardPair(source, destination);
			return await fsFacade.promises.rename(from, to);
		},
		copyFile: async (source: unknown, destination: unknown) => {
			const [from, to] = guardPair(source, destination);
			return await fsFacade.promises.copyFile(from, to);
		}
	}
};

const invokeChannels = new Set(['write-file', 'get-dir-path', 'relaunch-app']);
const sendChannels = new Set([
	'force-close-window',
	'set-device-pixel-ratio',
	'add-command-line-switch',
	'remove-command-line-switch'
]);
const syncChannels = new Set(['get-command-line-switch', 'has-command-line-switch']);
const eventChannels = new Set(['before-close-window']);

const ipcRendererFacade = {
	invoke: async (channel: string, ...args: unknown[]) => {
		if (!invokeChannels.has(channel)) {
			throw new Error(`[yami] IPC channel "${channel}" is not available in the player`);
		}
		return await ipcRenderer.invoke(channel, ...args);
	},
	send: (channel: string, ...args: unknown[]) => {
		if (!sendChannels.has(channel)) return;
		ipcRenderer.send(channel, ...args);
	},
	sendSync: (channel: string, ...args: unknown[]) => {
		if (!syncChannels.has(channel)) return undefined;
		return ipcRenderer.sendSync(channel, ...args);
	},
	on: (channel: string, listener: (...args: unknown[]) => void) => {
		if (!eventChannels.has(channel)) return;
		ipcRenderer.on(channel, (_event, ...args) => listener(...args));
	}
};

const modules: Record<string, unknown> = {
	fs: guardedFs,
	path: pathFacade,
	electron: { ipcRenderer: ipcRendererFacade }
};

const runtimeRequire = (moduleId: string): unknown => {
	const key = moduleId.startsWith('node:') ? moduleId.slice(5) : moduleId;
	const value = modules[key];
	if (!value) throw new Error(`[yami] module "${moduleId}" is not available in the player`);
	return value;
};

const bufferFacade = {
	from: (value: unknown) => {
		if (value instanceof ArrayBuffer) return new Uint8Array(value);
		if (ArrayBuffer.isView(value)) {
			return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
		}
		if (typeof value === 'string') return new TextEncoder().encode(value);
		if (Array.isArray(value)) return Uint8Array.from(value);
		return new Uint8Array(value as ArrayLike<number>);
	}
};

contextBridge.exposeInMainWorld('require', runtimeRequire);
contextBridge.exposeInMainWorld('__dirname', projectRoot);
contextBridge.exposeInMainWorld('__filename', `${projectRoot}/index.html`);
contextBridge.exposeInMainWorld('process', {
	platform: process.platform,
	versions: {
		electron: process.versions.electron,
		chrome: process.versions.chrome,
		node: process.versions.node,
		v8: process.versions.v8
	},
	argv: debug ? ['--debug-mode'] : [],
	cwd: () => projectRoot
});
contextBridge.exposeInMainWorld('Buffer', bufferFacade);

void webFrame.executeJavaScriptInIsolatedWorld(0, [
	{
		code: `Uint8Array.prototype.toString = function () { return new TextDecoder().decode(this); };`
	}
]);
