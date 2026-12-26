import { createApp } from 'vue';
import { WINDOW_LOCALIZE_KEY } from '@open-yami/ui-kit';
import App from './App.vue';
import { pinia } from '@app/stores/pinia';
import { initYamiI18n } from '@app/i18n';
import { windowLocalizeAdapter } from '@app/localize/dom-localizer';
import { vFocus } from '@app/directives/focus';
import { vTip } from '@app/directives/tip';
import { vWheel } from '@app/directives/wheel';
import '@app/main/startup.ts';
import '@app/plugins/dev-hmr';
import { consumeHmrSession } from '@app/plugins/hmr-session';
import { getHomeStore } from '@app/stores/home';
import { emitCustom, onCustom } from '@app/events/custom-events';
import { markBoot } from '@app/utils/boot-timeline';

markBoot('main-body');

const BOOT_SPLASH_TIMEOUT = 15000;

const appContainer = document.getElementById('app');

const bootSplashTimer = window.setTimeout(() => {
	dismissBootSplash('timeout');
}, BOOT_SPLASH_TIMEOUT);

function dismissBootSplash(reason: 'home' | 'failed' | 'timeout'): void {
	window.clearTimeout(bootSplashTimer);
	const splash = appContainer?.firstElementChild;
	if (!splash || splash.id !== 'yami-boot') return;
	splash.remove();
	if (reason !== 'home') console.warn(`[boot] 加载层由非正常路径移除：${reason}`);
}

onCustom('boot-ready', (payload) => {
	dismissBootSplash(payload.ok ? 'home' : 'failed');
	if (!payload.ok) return;
	const session = consumeHmrSession();
	if (!session) return;
	window.setTimeout(() => {
		getHomeStore().openProject(session.projectPath);
	}, 200);
});

window.addEventListener('error', (e: ErrorEvent) => {
	if (e.message === 'ResizeObserver loop limit exceeded') {
		e.preventDefault();
		e.stopImmediatePropagation();
	}
});

let moduleLoadFailed = false;
const MODULE_RELOAD_KEY = 'yami:module-load-reloaded-at';
const markModuleLoadFailed = (): void => {
	if (moduleLoadFailed) return;
	moduleLoadFailed = true;
	console.warn('[module] 动态模块加载失败，开发服务器重连后将自动刷新');
};
const isModuleLoadFailure = (reason: unknown): boolean => {
	const message =
		reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : '';
	return /failed to fetch dynamically imported module|importing a module script failed|err_network_changed/i.test(
		message
	);
};
const reloadAfterReconnect = (): void => {
	if (!moduleLoadFailed) return;
	try {
		const last = Number(window.sessionStorage.getItem(MODULE_RELOAD_KEY) ?? 0);
		if (Date.now() - last < 10000) return;
		window.sessionStorage.setItem(MODULE_RELOAD_KEY, String(Date.now()));
	} catch {
		return;
	}
	window.location.reload();
};
window.addEventListener('vite:preloadError', (event) => {
	event.preventDefault();
	markModuleLoadFailed();
});
window.addEventListener('unhandledrejection', (event) => {
	if (!isModuleLoadFailure(event.reason)) return;
	event.preventDefault();
	markModuleLoadFailed();
});
window.addEventListener('vite:ws:connect', reloadAfterReconnect);
window.addEventListener('online', reloadAfterReconnect);

interface VueDebugInstance {
	type?: { name?: string; __name?: string; __file?: string } | null;
	parent?: VueDebugInstance | null;
}

function describeVueInstance(instance: unknown): string {
	const current = instance as VueDebugInstance | null | undefined;
	if (!current) return 'null';
	const type = current.type;
	const name = type?.__name ?? type?.name ?? type?.__file ?? 'Anonymous';
	return current.parent ? `${name} < ${describeVueInstance(current.parent)}` : name;
}

const app = createApp(App);
app.config.errorHandler = (error, instance, info) => {
	const name = describeVueInstance(instance);
	const message = error instanceof Error ? error.message : String(error);
	const stack = error instanceof Error && error.stack ? `\n${error.stack}` : '';
	console.error(`[vue] ${name} · ${info}: ${message}${stack}`);
};
app.use(pinia);
app.use(initYamiI18n({ autoLoad: true }));
app.provide(WINDOW_LOCALIZE_KEY, windowLocalizeAdapter);
app.directive('focus', vFocus);
app.directive('tip', vTip);
app.directive('wheel', vWheel);

/**
 * 等界面用到的字体就绪再挂载。
 *
 * 不等待的话，首次排版会用回退字体渲染 Inter / 图标字体，Chromium 在字体加载慢时
 * 会报「Slow network is detected. Fallback font will be used while loading」。
 * 用 `document.fonts.load` 显式触发并等待；最多等 1500ms，避免字体异常卡住启动。
 */
async function waitForEditorFonts(): Promise<void> {
	const faces = ['16px Inter', 'bold 16px "Inter Bold"', '16px Awesome'];
	const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 1500));
	await Promise.race([
		(async () => {
			await Promise.all(faces.map((face) => document.fonts.load(face).catch(() => [])));
			await document.fonts.ready;
		})(),
		timeout
	]);
}

if (appContainer) {
	void waitForEditorFonts().then(() => {
		app.mount(appContainer);
		markBoot('vue-mounted');
		emitCustom('vue-app-mounted');
	});
}
