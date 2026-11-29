import { createApp } from 'vue';
import App from './App.vue';
import { pinia } from '@app/stores/pinia';
import { initYamiI18n } from '@app/i18n';
import { vFocus } from '@app/directives/focus';
import { vTip } from '@app/directives/tip';
import { vWheel } from '@app/directives/wheel';
import '@app/main/startup.ts';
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

onCustom('boot-ready', (payload) => dismissBootSplash(payload.ok ? 'home' : 'failed'));

window.addEventListener('error', (e: ErrorEvent) => {
	if (e.message === 'ResizeObserver loop limit exceeded') {
		e.preventDefault();
		e.stopImmediatePropagation();
	}
});

const app = createApp(App);
app.use(pinia);
app.use(initYamiI18n({ autoLoad: true }));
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
