/* oxlint-disable eslint/no-restricted-properties */
import { vi } from 'vitest';
import { config } from '@vue/test-utils';
import { vFocus } from '@app/directives/focus';

if (typeof window.localStorage === 'undefined') {
	const store = new Map<string, string>();
	Object.defineProperty(window, 'localStorage', {
		configurable: true,
		value: {
			get length() {
				return store.size;
			},
			clear: () => store.clear(),
			getItem: (key: string) => store.get(key) ?? null,
			key: (index: number) => Array.from(store.keys())[index] ?? null,
			removeItem: (key: string) => {
				store.delete(key);
			},
			setItem: (key: string, value: string) => {
				store.set(key, String(value));
			}
		}
	});
}

// preload 桥 mock：测试环境无 preload，提供 window.yami 全量 vi.fn 占位
window.yami = {
	invoke: {
		startServer: vi.fn(),
		stopServer: vi.fn(),
		toQrcode: vi.fn(),
		getLocalIp: vi.fn(),
		toExcel: vi.fn(),
		fromExcel: vi.fn(),
		getDirPath: vi.fn(),
		writeFile: vi.fn(),
		waitWriteFile: vi.fn(),
		buildApk: vi.fn(),
		stopBuildApk: vi.fn(),
		tscFile: vi.fn(),
		validateJavaScript: vi.fn(() => Promise.resolve({})),
		minifyJavaScript: vi.fn(() => Promise.resolve({ code: '' })),
		updateMaxMinIcon: vi.fn(),
		showOpenDialog: vi.fn(),
		showSaveDialog: vi.fn(),
		trashItem: vi.fn(),
		downloadFile: vi.fn(),
		cancelDownload: vi.fn(),
		fetchJson: vi.fn(),
		aiChatStart: vi.fn(() => Promise.resolve({ streamId: '' })),
		aiChatAbort: vi.fn(() => Promise.resolve(true)),
		aiChatTest: vi.fn(() => Promise.resolve({ ok: true, message: '' })),
		relaunchApp: vi.fn(),
		updaterGetState: vi.fn(),
		updaterCheck: vi.fn(),
		updaterDownload: vi.fn(),
		updaterInstall: vi.fn(),
		pluginInstall: vi.fn(),
		pluginUninstall: vi.fn(),
		pluginListInstalled: vi.fn(),
		pluginDiscover: vi.fn()
	},
	sync: {
		getServerState: vi.fn(),
		getDirPathSync: vi.fn(),
		clipboardHas: vi.fn(),
		clipboardRead: vi.fn(),
		clipboardReadText: vi.fn(() => ''),
		clipboardWrite: vi.fn(),
		clipboardWriteText: vi.fn(),
		isBuildingApk: vi.fn(),
		getCommandLineSwitch: vi.fn(),
		hasCommandLineSwitch: vi.fn()
	},
	send: {
		minimizeWindow: vi.fn(),
		maximizeWindow: vi.fn(),
		closeWindow: vi.fn(),
		preventCloseWindow: vi.fn(),
		forceCloseWindow: vi.fn(),
		toggleFullScreen: vi.fn(),
		openPath: vi.fn(),
		openWithApplication: vi.fn(),
		openVscode: vi.fn(),
		showItemInFolder: vi.fn(),
		createPlayerWindow: vi.fn(),
		setDevicePixelRatio: vi.fn(),
		openDevTools: vi.fn(),
		setDisplayMode: vi.fn(),
		startTsc: vi.fn(),
		stopTsc: vi.fn(),
		addCommandLineSwitch: vi.fn(),
		removeCommandLineSwitch: vi.fn()
	},
	events: {
		on: vi.fn(),
		once: vi.fn(),
		off: vi.fn()
	},
	files: {
		getPathForFile: vi.fn(() => '')
	}
};

// 编辑器 legacy 模块顶层副作用依赖的通用 DOM 元素（jsdom 默认不存在）
for (const id of ['tooltip', 'window-ambient']) {
	if (!document.getElementById(id)) {
		const el = document.createElement('div');
		el.id = id;
		document.body.appendChild(el);
	}
}

// i18n（→ dom-localizer → element-utils）顶层副作用依赖 #tooltip，须在注入后导入
const { initYamiI18n } = await import('@app/i18n');

config.global.plugins = [initYamiI18n()];
// 这里只注册 v-focus。**不要**在此注册真实 v-tip：setup 期的 `import` 会先于各 spec 的
// `vi.mock('@app/utils/element-utils')` 实例化 tip.ts（连带的 element-utils 也就定成真身），
// 使 `directives/__tests__/tip.spec.ts` 的模块 mock 失效（实测 3 例转红 2 例）。
// 需要 v-tip 的用例在 mount 时自带 `global.directives`；这里挂 no-op 只消除未注册警告。
const noopTip = {
	mounted: () => undefined,
	updated: () => undefined,
	unmounted: () => undefined
};
config.global.directives = { focus: vFocus, tip: noopTip };

vi.mock('electron', () => ({
	ipcRenderer: {
		invoke: vi.fn(),
		send: vi.fn(),
		on: vi.fn(),
		once: vi.fn(),
		off: vi.fn(),
		removeListener: vi.fn(),
		removeAllListeners: vi.fn()
	},
	shell: {
		openExternal: vi.fn(),
		openPath: vi.fn(),
		showItemInFolder: vi.fn()
	},
	webFrame: {
		getZoomFactor: vi.fn(() => 1),
		setZoomFactor: vi.fn()
	}
}));

// legacy inspector 页面由 composable/组件顶层侧效应 import 注册挂载点，
// 测试环境统一 mock 为空模块，避免 IIFE 覆盖各测试文件的 Inspector 挂载点 mock
vi.mock('@app/inspector/file-scene-page.ts', () => ({}));
vi.mock('@app/inspector/file-ui-page.ts', () => ({}));
vi.mock('@app/inspector/file-animation-page.ts', () => ({}));
vi.mock('@app/inspector/file-particle-page.ts', () => ({}));
vi.mock('@app/inspector/file-tileset-page.ts', () => ({}));
vi.mock('@app/inspector/file-actor-page.ts', () => ({}));
vi.mock('@app/inspector/file-entity-page.ts', () => ({}));
vi.mock('@app/inspector/file-trigger-page.ts', () => ({}));
vi.mock('@app/inspector/file-event-page.ts', () => ({}));
vi.mock('@app/inspector/file-image-page.ts', () => ({}));
vi.mock('@app/inspector/file-audio-page.ts', () => ({}));
vi.mock('@app/inspector/file-video-page.ts', () => ({}));
vi.mock('@app/inspector/file-font-page.ts', () => ({}));
vi.mock('@app/inspector/file-script-page.ts', () => ({}));
vi.mock('@app/inspector/scene-actor-page.ts', () => ({}));
vi.mock('@app/inspector/scene-region-page.ts', () => ({}));
vi.mock('@app/inspector/scene-light-page.ts', () => ({}));
vi.mock('@app/inspector/scene-animation-page.ts', () => ({}));
vi.mock('@app/inspector/scene-particle-page.ts', () => ({}));
vi.mock('@app/inspector/scene-parallax-page.ts', () => ({}));
vi.mock('@app/inspector/scene-tilemap-page.ts', () => ({}));
vi.mock('@app/inspector/element-page.ts', () => ({}));
vi.mock('@app/inspector/element-image-page.ts', () => ({}));
vi.mock('@app/inspector/element-text-page.ts', () => ({}));
vi.mock('@app/inspector/element-textbox-page.ts', () => ({}));
vi.mock('@app/inspector/element-dialog-page.ts', () => ({}));
vi.mock('@app/inspector/element-progress-page.ts', () => ({}));
vi.mock('@app/inspector/element-button-page.ts', () => ({}));
vi.mock('@app/inspector/element-animation-page.ts', () => ({}));
vi.mock('@app/inspector/element-video-page.ts', () => ({}));
vi.mock('@app/inspector/element-window-page.ts', () => ({}));
vi.mock('@app/inspector/element-container-page.ts', () => ({}));
vi.mock('@app/inspector/element-reference-page.ts', () => ({}));
vi.mock('@app/inspector/animation-action-page.ts', () => ({}));

vi.mock('@app/inspector/animation-bone-frame-page.ts', () => ({}));
vi.mock('@app/inspector/animation-sprite-layer-page.ts', () => ({}));
vi.mock('@app/inspector/animation-sprite-frame-page.ts', () => ({}));
vi.mock('@app/inspector/animation-particle-layer-page.ts', () => ({}));
vi.mock('@app/inspector/animation-particle-frame-page.ts', () => ({}));

vi.mock('@app/inspector/particle-layer-page.ts', () => ({}));

// WebGL mock（jsdom 无 canvas 实现——GL 初始化需要 getContext/getExtension）
const mockContext = new Proxy(
	{
		getExtension: () => null,
		getParameter: () => null,
		getContextAttributes: () => null,
		getShaderPrecisionFormat: () => ({ rangeMin: 0, rangeMax: 0, precision: 0 }),
		measureText: () => ({ width: 0 }),
		createLinearGradient: () => ({ addColorStop: () => undefined })
	},
	{
		get(target, prop) {
			if (prop in target) {
				return target[prop as keyof typeof target];
			}
			return () => undefined;
		},
		set(target, prop, value) {
			target[prop as keyof typeof target] = value;
			return true;
		}
	}
);
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement): typeof mockContext {
	return mockContext;
	// oxlint-disable-next-line no-explicit-any
} as any;

// legacy 原型扩展（RadioBox 等包装层依赖——regexp.ts 未随测试加载）
// oxlint-disable-next-line no-explicit-any
(RegExp as any).number = /^-?\d+(?:\.\d+)?$/;

// jsdom 未实现 scrollTo / scrollIntoView：工具窗口挂载后会调用它们（例如导出 APK 面板）
if (typeof Element.prototype.scrollTo !== 'function') {
	Element.prototype.scrollTo = function (): void {
		return undefined;
	};
}
if (typeof Element.prototype.scrollIntoView !== 'function') {
	Element.prototype.scrollIntoView = function (): void {
		return undefined;
	};
}
