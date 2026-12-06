import { YamiIpc } from '@app/services/ipc/bridge.ts';
import axios, { type AxiosRequestConfig } from 'axios';

const proxyRewrite = (url: string): string => {
	if (!(import.meta as { env?: { DEV?: boolean } }).env?.DEV) return url;
	const rawMatch = url.match(/https:\/\/raw\.githubusercontent\.com(\/.*)$/);
	if (rawMatch) return '/github-raw' + rawMatch[1];
	const jsdelivrMatch = url.match(/https:\/\/cdn\.jsdelivr\.net(\/.*)$/);
	if (jsdelivrMatch) return '/jsdelivr' + jsdelivrMatch[1];
	return url;
};

class _NetInstance {
	public get = (url: string, config?: AxiosRequestConfig) => axios.get(proxyRewrite(url), config);
	public post = (url: string, data?: unknown, config?: AxiosRequestConfig) =>
		axios.post(proxyRewrite(url), data, config);
	public isCancel = (token: unknown) => axios.isCancel(token);
	cancelQueue: { cancel: (msg?: string) => void }[] = [];

	constructor() {
		window.addEventListener('beforeunload', () => this.cancelAllDownloads());
	}

	async downloadFileWithProgress({
		url,
		outputPath,
		onProgress,
		onCancelToken,
		method = 'get'
	}: {
		url: string;
		outputPath: string;
		onProgress: (progressEvent: unknown) => void;
		onCancelToken: (cb: () => void) => void;
		method?: string;
	}) {
		const id = `download-${Date.now()}-${Math.random().toString(36).slice(2)}`;
		const listener = (_event: unknown, payload: unknown) => {
			const progress = payload as { id?: string; loaded?: number; total?: number };
			if (progress.id !== id) return;
			onProgress?.({
				loaded: progress.loaded ?? 0,
				total: progress.total ?? 0
			});
		};
		const source = {
			cancel: () => {
				void YamiIpc.invoke.cancelDownload(id);
			}
		};

		YamiIpc.events.on('resource-download-progress', listener);
		this.cancelQueue.push(source);
		onCancelToken?.(() => source.cancel());

		try {
			return await YamiIpc.invoke.downloadFile({
				id,
				url,
				outputPath,
				method: method.toUpperCase()
			});
		} catch (error: unknown) {
			const message = (error as { message?: string })?.message ?? '';
			if (message.includes('取消')) {
				throw new axios.Cancel('用户主动取消下载');
			}
			console.error('下载出错：', error);
			throw error;
		} finally {
			YamiIpc.events.off('resource-download-progress', listener);
			this.cancelQueue = this.cancelQueue.filter((item) => item !== source);
		}
	}

	cancelAllDownloads() {
		this.cancelQueue.forEach((source) => {
			source.cancel('取消所有下载');
		});
		this.cancelQueue = [];
	}
}

export const Net = new _NetInstance();
