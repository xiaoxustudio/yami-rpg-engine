import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { createTestElementRegistry } from '@app/__tests__/test-registry';
import { createPinia, setActivePinia } from 'pinia';
import { useCurveWindow, type CurveFrame } from '@app/composables/useCurveWindow';
const animationEls = createTestElementRegistry();
import { testRegisterElement } from '@app/__tests__/test-registry';
import { Animation } from '@app/animation/animation-window.ts';
import { Data } from '@app/data/data-object.ts';
import { Easing } from '@app/data/transition-window.ts';
import { Timer } from '@app/utils/timer';
import { read } from '@app/utils/element-utils';

vi.mock('@app/utils/css', async (importOriginal) => ({
	...(await importOriginal<typeof import('@app/utils/css')>()),
	getDevicePixelContentBoxSize: () => ({ width: 100, height: 50 })
}));

const CURVE_IDS = [
	'animation-easing',
	'animation-easing-head',
	'animation-easing-id',
	'animation-easing-canvas',
	'animation-easing-settings'
];

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

vi.mock('@app/animation/animation-window.ts', () => ({
	Animation: {
		planToSave: vi.fn(),
		history: { save: vi.fn() },
		motion: { id: 'motion-1' },
		direction: 0,
		target: null
	}
}));

vi.mock('@app/data/data-object.ts', () => ({
	Data: {
		easings: { map: {} },
		createEasingItems: vi.fn(() => [])
	}
}));

vi.mock('@app/data/transition-window.ts', () => {
	const curveMap = { count: 0, update: vi.fn() };
	return {
		Easing: {
			CurveMap: vi.fn(function () {
				return curveMap;
			}),
			startPoint: { x: 0, y: 0 },
			endPoint: { x: 1, y: 1 },
			open: vi.fn()
		}
	};
});

vi.mock('@app/engine/layout/layout.ts', () => {
	const nav = {
		getBoundingClientRect: () => ({ left: 10, right: 50 }),
		lastElementChild: { getBoundingClientRect: () => ({ right: 90 }) }
	};
	return {
		Layout: {
			getGroupOfElement: vi.fn(() => ({ nav }))
		},
		headNavOf: vi.fn(() => nav),
		lastNavItemOf: vi.fn(
			(target: { lastElementChild?: unknown } | null | undefined) =>
				target?.lastElementChild ?? null
		)
	};
});

vi.mock('@app/utils/timer', () => ({
	Timer: { appendUpdater: vi.fn(), removeUpdater: vi.fn() }
}));

const getPage = (): HTMLElement => document.getElementById('animation-easing') as HTMLElement;

const getList = (): HTMLElement => document.getElementById('animation-easing-id') as HTMLElement;

type ListOption = { name?: string; tip?: string };
let listItems: Array<{ name: string; value: string; tip?: string }> = [];
let listValue: unknown = null;
let listControl: {
	loadItems: Mock;
	setItemNames: Mock;
	setRelatedVisible: Mock;
};

const createListControl = () => {
	listItems = [];
	listValue = null;
	const control = {
		read: vi.fn(() => listValue),
		write: vi.fn((value: unknown) => {
			listValue = value;
		}),
		loadItems: vi.fn((items: unknown[]) => {
			listItems = items as typeof listItems;
		}),
		setItemNames: vi.fn((options: Record<string, string | ListOption>) => {
			for (const item of listItems) {
				const option = options[item.value];
				if (typeof option === 'string') item.name = option;
				else if (option?.name !== undefined) item.name = option.name;
			}
		}),
		setRelatedVisible: vi.fn((visible: boolean) => {
			getList().classList.toggle('hidden', !visible);
		})
	};
	const listEl = getList() as HTMLElement & { __vueParentComponent?: unknown };
	Object.defineProperty(listEl, '__vueParentComponent', {
		configurable: true,
		value: {
			exposed: { root: listEl, ...control },
			parent: null,
			type: { name: 'TestListControl' }
		}
	});
	listControl = control;
	return control;
};

const getCanvas = (): HTMLElement & {
	width: number;
	height: number;
	textColor?: string;
	gridColor?: string;
	axisColor?: string;
	curveColor?: string;
} =>
	document.getElementById('animation-easing-canvas') as HTMLElement & {
		width: number;
		height: number;
		textColor?: string;
		gridColor?: string;
		axisColor?: string;
		curveColor?: string;
	};

const mountAndInit = async (): Promise<{
	curve: ReturnType<typeof useCurveWindow>;
}> => {
	const page = getPage();
	Object.defineProperty(page, 'clientWidth', { value: 300 });
	createListControl();
	const curve = useCurveWindow();
	curve.initialize();
	return { curve };
};

describe('useCurveWindow（动画过渡曲线窗口 composable：渲染状态机 + open/load/close）', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = `
			<div id="animation-easing">
				<div id="animation-easing-head"></div>
				<div id="animation-easing-settings"></div>
				<div id="animation-easing-id"></div>
				<canvas id="animation-easing-canvas" width="0" height="0"></canvas>
			</div>
		`;
		vi.stubGlobal('CSS', {
			getDevicePixelContentBoxSize: () => ({ width: 100, height: 50 })
		});
		for (const id of CURVE_IDS) {
			testRegisterElement(animationEls, id, document.getElementById(id));
		}
		vi.mocked(Data).easings = { map: {} };
		(Animation.history.save as Mock).mockClear();
		(Animation.planToSave as Mock).mockClear();
		vi.mocked(Timer.appendUpdater)!.mockClear();
		vi.mocked(Timer.removeUpdater)!.mockClear();
		vi.mocked(Easing).open.mockClear();
	});

	it('initialize 绑定 DOM、创建曲线图与默认项', async () => {
		const { curve } = await mountAndInit();
		expect(curve.curveMap).toBeTruthy();
		expect(getPage().classList.contains('hidden')).toBe(true);
		expect(getList().classList.contains('hidden')).toBe(true);
		curve.open();
		expect(listControl.loadItems).toHaveBeenCalled();
		expect(listItems[0]).toEqual({ name: 'No Easing', value: '' });
		curve.close();
	});

	it('list 组件本地化更新默认项名称', async () => {
		const { curve } = await mountAndInit();
		curve.open();
		listControl.setItemNames({ '': 'No Easing' });
		expect(listItems[0].name).toBe('No Easing');
		listControl.setItemNames({ '': 'Linear' });
		expect(listItems[0].name).toBe('Linear');
		curve.close();
	});

	it('open 显示页面、填充 easing 选项并启动渲染', async () => {
		const { curve } = await mountAndInit();
		curve.open();
		expect(curve.state).toBe('open');
		expect(getPage().classList.contains('hidden')).toBe(false);
		expect(getCanvas().width).toBe(100);
		expect(Data.createEasingItems).toHaveBeenCalled();
		expect(Timer.appendUpdater).toHaveBeenCalledWith(
			'sharedRendering2',
			curve.renderingFunction
		);
	});

	it('load 载入目标帧写入 easingId，load(null) 清空选择', async () => {
		const { curve } = await mountAndInit();
		const key = document.createElement('div');
		const frame = { easingId: 'easing-1', key };
		curve.load(frame);
		expect(curve.target).toBe(frame);
		expect(getList().classList.contains('hidden')).toBe(false);
		expect(read(getList())).toBe('easing-1');
		curve.load(null);
		expect(curve.target).toBeNull();
		expect(curve.index).toBeNull();
		expect(getList().classList.contains('hidden')).toBe(true);
	});

	it('load 同一目标不重复载入', async () => {
		const { curve } = await mountAndInit();
		const key = document.createElement('div');
		const frame = { easingId: 'easing-1', key };
		curve.load(frame);
		curve.load(frame);
		expect(read(getList())).toBe('easing-1');
	});

	it('easingIdWrite 更新选中 id 并刷新曲线', async () => {
		const { curve } = await mountAndInit();
		curve.open();
		const event = new Event('write') as Event & { value?: string };
		event.value = 'easing-1';
		curve.easingIdWrite(event);
		expect(curve.index).toBe('easing-1');
		expect(Timer.appendUpdater).toHaveBeenCalledWith(
			'sharedRendering2',
			curve.renderingFunction
		);
	});

	it('easingIdInput 保存历史、写入目标帧并更新时间轴样式', async () => {
		const { curve } = await mountAndInit();
		const key = document.createElement('div');
		const frame = { easingId: 'easing-1', key } as CurveFrame;
		curve.load(frame);
		curve.open();
		const event = new Event('input') as Event & { value?: string };
		event.value = 'easing-2';
		curve.easingIdInput(event);
		expect(Animation.planToSave).toHaveBeenCalled();
		expect(Animation.history.save).toHaveBeenCalledWith(
			expect.objectContaining({
				type: 'animation-easing-change',
				target: frame,
				easingId: 'easing-1'
			})
		);
		expect(frame.easingId).toBe('easing-2');
		expect(key.classList.contains('easing')).toBe(true);
	});

	it('themechange 切换画布配色', async () => {
		const { curve: _curve } = await mountAndInit();
		const event = new Event('themechange') as Event & { value?: string };
		event.value = 'dark';
		window.dispatchEvent(event);
		expect(getCanvas().gridColor).toBe('#404040');
		expect(getCanvas().curveColor).toBe('#d8d8d8');
	});

	it('datachange 重置选中并刷新选项', async () => {
		const { curve } = await mountAndInit();
		curve.open();
		const writeEvent = new Event('write') as Event & { value?: string };
		writeEvent.value = 'easing-1';
		curve.easingIdWrite(writeEvent);
		const event = new Event('datachange') as Event & { key?: string };
		event.key = 'easings';
		window.dispatchEvent(event);
		expect(curve.index).toBeNull();
		expect(read(getList())).toBe('easing-1');
	});

	it('settingsPointerdown 打开过渡窗口', async () => {
		const { curve } = await mountAndInit();
		curve.settingsPointerdown(new PointerEvent('pointerdown'));
		expect(Easing.open).toHaveBeenCalled();
	});

	it('close 关闭页面并停止渲染', async () => {
		const { curve } = await mountAndInit();
		curve.open();
		curve.close();
		expect(curve.state).toBe('closed');
		expect(getPage().classList.contains('hidden')).toBe(true);
		expect(Timer.removeUpdater).toHaveBeenCalledWith(
			'sharedRendering2',
			curve.renderingFunction
		);
	});

	it('legacy Curve 入口 initialize/open/close/load 转发 composable', async () => {
		const { Curve: CurveController } = await import('@app/animation/curve-window.ts');
		const page = getPage();
		Object.defineProperty(page, 'clientWidth', { value: 300 });
		createListControl();
		CurveController.initialize!();
		CurveController.open!();
		expect(CurveController.state).toBe('open');
		const key = document.createElement('div');
		const frame = { easingId: 'easing-1', key };
		CurveController.load!(frame);
		expect(CurveController.target).toBe(frame);
		CurveController.easingIdWrite?.({ value: 'easing-2' });
		expect(CurveController.index).toBe('easing-2');
		CurveController.close!();
		expect(CurveController.state).toBe('closed');
	});
});
