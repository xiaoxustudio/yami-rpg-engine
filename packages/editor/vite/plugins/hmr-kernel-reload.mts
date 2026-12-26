import type { Plugin, ViteDevServer } from 'vite';
import { relative } from 'node:path';

/**
 * 原型级内核模块：改完必须**整页刷新**，热替换回灌不到已挂载实例。
 *
 * 这些模块在挂载时把方法面 `Object.setPrototypeOf(el, xxxPrototype)` 装到 DOM 元素上
 * （命令列表、树列表、各种 *-api）。Vite 热替换只换**模块**里的新对象，运行中的元素
 * 仍指向旧 prototype ⇒ 界面看着没变、行为还是旧的，还不报错。比"热更失败"更糟的是
 * 它**静默**：只有关掉窗口重开或手按 Ctrl+R 才恢复。
 *
 * 这里只做两件事（仅 dev 生效）：
 *   1. 把 root 之外的 ui-kit 源码显式加进 watcher（跨包文件偶发不被监听）；
 *   2. 命中原型级内核文件时直接 `full-reload`，并在控制台说明原因。
 *
 * 普通组件/样式/业务模块不走这里，仍然是正常的 HMR。
 */
const KERNEL_PATTERNS: RegExp[] = [
	// ui-kit 的 *-api.ts（number-box-api / command-api / tree-api …）都在挂载期给元素装方法
	/(?:^|[\\/])packages[\\/]ui-kit[\\/]src[\\/].*[\\/][^\\/]*-api\.ts$/,
	/(?:^|[\\/])packages[\\/]ui-kit[\\/]src[\\/].*[\\/]command-core\.ts$/,
	// 编辑器侧给这些原型补挂窗口方法的模块
	/(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]components[\\/]command-list\.ts$/,
	/(?:^|[\\/])packages[\\/]editor[\\/]src[\\/]module[\\/]eslints\.ts$/
];

const HOST_PLATFORM_PATTERN =
	/(?:^|[\\/])packages[\\/](?:plugin-host|plugin-sdk)[\\/]src[\\/].*\.ts$/;

export const isKernelModule = (file: string): boolean =>
	KERNEL_PATTERNS.some((pattern) => pattern.test(file));

export const isHostPlatformModule = (file: string): boolean => HOST_PLATFORM_PATTERN.test(file);

export interface HmrKernelReloadOptions {
	/** 仅 dev + ui-kit 走源码时启用；用 dist 时改了源码本来就不会进图。 */
	enabled: boolean;
	/** 需要额外监听（root 之外）的目录，通常是 ui-kit/src。 */
	watchDirs?: string[];
}

export function hmrKernelReload(options: HmrKernelReloadOptions): Plugin {
	const { enabled, watchDirs = [] } = options;

	const reload = (server: ViteDevServer, file: string): void => {
		server.config.logger.info(
			`[hmr] ${relative(server.config.root, file)} 是原型级内核模块：已整页刷新（热替换回灌不到已挂载实例）`,
			{ timestamp: true }
		);
		server.ws.send({ type: 'full-reload', path: '*' });
	};

	return {
		name: 'yami-hmr-kernel-reload',
		apply: 'serve',

		configureServer(server: ViteDevServer) {
			if (!enabled) {
				server.config.logger.info(
					'[hmr] ui-kit 当前不是以源码方式引入（VITE_UI_KIT=dist 或非 VITE_SERVE 启动）：改 ui-kit 源码不会进图，需要先重新构建',
					{ timestamp: true }
				);
				return;
			}
			for (const dir of watchDirs) {
				// chokidar 会去重；root 之外的包偶尔漏监听，这里显式加一次
				server.watcher.add(dir);
			}
			server.config.logger.info(
				`[hmr] 原型级内核模块改动将整页刷新（监听：${watchDirs.join(', ') || '默认'}）`,
				{ timestamp: true }
			);
		},

		hotUpdate(context) {
			if (isHostPlatformModule(context.file)) {
				context.server.config.logger.info(
					`[hmr] ${relative(context.server.config.root, context.file)} 属于插件宿主/SDK：会话保留刷新`,
					{ timestamp: true }
				);
				context.server.ws.send({
					type: 'custom',
					event: 'yami:preserve-session',
					data: { reason: relative(context.server.config.root, context.file) }
				});
				setTimeout(() => {
					context.server.ws.send({ type: 'full-reload', path: '*' });
				}, 200);
				return [];
			}
			if (!enabled) return;
			if (!isKernelModule(context.file)) return;
			reload(context.server, context.file);
			// 返回空数组：不再把这个文件交给普通 HMR 流程
			return [];
		}
	};
}
