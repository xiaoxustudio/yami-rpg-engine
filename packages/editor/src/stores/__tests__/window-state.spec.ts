import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAttributeStore, attributeStateKeys } from '@app/stores/attribute';
import { getEnumStore, enumStateKeys } from '@app/stores/enum';
import { getVariableStore, variableStateKeys } from '@app/stores/variable';
import { getWindowStore, windowStateKeys } from '@app/stores/window';
import { Attribute } from '@app/attribute/attribute-window.ts';
import { Enum } from '@app/enum/enum-window.ts';
import { Variable } from '@app/variable/variable.ts';
import { Window } from '@app/tools/window-object';
import { createTestElementRegistry } from '@app/__tests__/test-registry';
import { testRegisterElement } from '@app/__tests__/test-registry';
import { primeWindows } from '@app/tools/window-registry';
import { setWindowHandle } from '@app/composables/window-handles';

const { stackLayoutMock, stackTitleMock } = vi.hoisted(() => ({
	stackLayoutMock: {
		disableFocusableElements: vi.fn(),
		enableFocusableElements: vi.fn()
	},
	stackTitleMock: {
		pointerenter: vi.fn(),
		pointermove: vi.fn()
	}
}));
vi.mock('@app/tools/window-cluster', () => ({
	Layout: stackLayoutMock,
	Title: stackTitleMock
}));

/** 窗口根注册表：生产侧已删（窗口根按 DOM id 查），这里保留一个本地实例给夹具用。 */
const windowShellEls = createTestElementRegistry();

describe('useAttributeStore（Attribute 窗口状态桥接）', () => {
	it('初始状态默认值', () => {
		const store = getAttributeStore();
		expect(store.state.mode).toBe(null);
		expect(store.state.target).toBe(null);
		expect(store.state.changed).toBe(false);
		expect(store.state.selected).toBe(null);
	});

	it('状态键完整（9 项）', () => {
		const store = getAttributeStore();
		expect(attributeStateKeys).toHaveLength(9);
		for (const key of attributeStateKeys) {
			expect(key in store.state, String(key)).toBe(true);
		}
	});

	it('赋值可读回（模式/目标/数据）', () => {
		const store = getAttributeStore();
		store.state.mode = 'normal';
		store.state.target = { id: 't1' };
		store.state.changed = true;
		expect(store.state.mode).toBe('normal');
		expect(store.state.target.id).toBe('t1');
		expect(store.state.changed).toBe(true);
	});

	it('legacy 写入经 store 生效（store 为源）', () => {
		const store = getAttributeStore();
		Attribute.mode = 'group';
		expect(store.state.mode).toBe('group');
		Attribute.data = [{ id: 'a1' }];
		expect(store.state.data?.[0]?.id).toBe('a1');
		Attribute.changed = true;
		expect(store.state.changed).toBe(true);
		store.state.mode = 'normal';
		store.state.data = null;
		store.state.changed = false;
		expect(Attribute.mode).toBe('normal');
		expect(Attribute.data).toBe(null);
		expect(Attribute.changed).toBe(false);
	});
});

describe('useEnumStore（Enum 窗口状态桥接）', () => {
	it('初始状态默认值', () => {
		const store = getEnumStore();
		expect(store.state.mode).toBe(null);
		expect(store.state.changed).toBe(false);
		expect(store.state.selected).toBe(null);
	});

	it('赋值可读回（模式/数据/idMap）', () => {
		const store = getEnumStore();
		store.state.mode = 'normal';
		store.state.data = [{ id: 'e1' }];
		store.state.idMap = { e1: true };
		expect(store.state.data[0].id).toBe('e1');
		expect(store.state.idMap.e1).toBe(true);
	});

	it('状态键完整（9 项）', () => {
		const store = getEnumStore();
		expect(enumStateKeys).toHaveLength(9);
		for (const key of enumStateKeys) {
			expect(key in store.state, String(key)).toBe(true);
		}
	});

	it('legacy 写入经 store 生效（store 为源）', () => {
		const store = getEnumStore();
		Enum.mode = 'string';
		expect(store.state.mode).toBe('string');
		Enum.data = [{ id: 'e1' }];
		expect(store.state.data?.[0]?.id).toBe('e1');
		Enum.changed = true;
		expect(store.state.changed).toBe(true);
		store.state.mode = 'normal';
		store.state.data = null;
		store.state.changed = false;
		expect(Enum.mode).toBe('normal');
		expect(Enum.data).toBe(null);
		expect(Enum.changed).toBe(false);
	});
});

describe('useVariableStore（Variable 窗口状态桥接）', () => {
	it('初始状态默认值', () => {
		const store = getVariableStore();
		expect(store.state.target).toBe(null);
		expect(store.state.data).toBe(null);
		expect(store.state.changed).toBe(false);
		expect(store.state.selected).toBe(null);
	});

	it('状态键完整（6 项）', () => {
		const store = getVariableStore();
		expect(variableStateKeys).toHaveLength(6);
		for (const key of variableStateKeys) {
			expect(key in store.state, String(key)).toBe(true);
		}
	});

	it('赋值可读回（目标/数据/idMap/history）', () => {
		const store = getVariableStore();
		store.state.target = { id: 'v1' };
		store.state.data = [{ id: 'v1' }];
		store.state.idMap = { v1: true };
		store.state.history = { save: () => undefined } as any;
		store.state.changed = true;
		expect(store.state.target.id).toBe('v1');
		expect(store.state.data[0].id).toBe('v1');
		expect(store.state.idMap.v1).toBe(true);
		expect(typeof store.state.history!.save).toBe('function');
		expect(store.state.changed).toBe(true);
	});

	it('legacy 写入经 store 生效（store 为源）', () => {
		const store = getVariableStore();
		Variable.data = [{ id: 'v1' }];
		expect(store.state.data?.[0]?.id).toBe('v1');
		Variable.changed = true;
		expect(store.state.changed).toBe(true);
		store.state.data = null;
		store.state.changed = false;
		expect(Variable.data).toBe(null);
		expect(Variable.changed).toBe(false);
	});
});

describe('useWindowStore（Window 状态反转：store 为源）', () => {
	it('初始状态默认值', () => {
		const store = getWindowStore();
		expect(store.positionMode).toBe('center');
		expect(store.absolutePos).toEqual({ x: 0, y: 0 });
		expect(store.overlapRoot).toBe(null);
		expect(store.activeElement).toBe(null);
		expect(store.modal).toBe(false);
	});

	it('状态键完整（6 项）', () => {
		const store = getWindowStore();
		expect(windowStateKeys).toHaveLength(6);
		for (const key of windowStateKeys) {
			expect(key in store, String(key)).toBe(true);
		}
	});

	it('字段直接赋值读回（定位/焦点）', () => {
		const store = getWindowStore();
		const frame = document.createElement('div');
		store.positionMode = 'absolute';
		store.absolutePos = { x: 120, y: 240 };
		store.overlapRoot = frame;
		store.activeElement = document.body;
		expect(store.positionMode).toBe('absolute');
		expect(store.absolutePos).toEqual({ x: 120, y: 240 });
		expect(store.overlapRoot).toBe(frame);
		expect(store.activeElement).toBe(document.body);
		store.positionMode = 'center';
		store.absolutePos = { x: 0, y: 0 };
		store.overlapRoot = null;
		store.activeElement = null;
	});

	it('桥接：legacy 写入经 store 生效（store 为源）', () => {
		const store = getWindowStore();
		Window.positionMode = 'overlap';
		expect(store.positionMode).toBe('overlap');
		store.positionMode = 'center';
		expect(Window.positionMode).toBe('center');
		Window.activeElement = document.body;
		expect(store.activeElement).toBe(document.body);
		Window.activeElement = null;
		expect(store.activeElement).toBe(null);
	});

	it('legacy setPositionMode 写入经 store 生效', () => {
		const store = getWindowStore();
		const frame = document.createElement('div');
		frame.id = 'overlap-window';
		document.body.appendChild(frame);
		getWindowStore().syncStack([frame.id]);
		Window.setPositionMode!('absolute');
		expect(store.positionMode).toBe('absolute');
		Window.setPositionMode!('overlap');
		expect(store.positionMode).toBe('overlap');
		expect(store.overlapRoot).toBe(frame);
		Window.setPositionMode!('center');
		expect(store.positionMode).toBe('center');
		expect(store.overlapRoot).toBe(null);
		getWindowStore().syncStack([]);
		frame.remove();
	});

	it('legacy saveActiveElement/restoreActiveElement 写入经 store 生效', () => {
		const store = getWindowStore();
		const input = document.createElement('input');
		document.body.appendChild(input);
		input.focus();
		Window.saveActiveElement!();
		expect(store.activeElement).toBe(input);
		Window.restoreActiveElement!();
		expect(store.activeElement).toBe(null);
		input.remove();
	});
});

interface StackTestFrame extends HTMLElement {
	open: () => void;
	close: () => boolean;
	closeEventEnabled: boolean;
	enableAmbient: boolean;
}

let stackFrames: StackTestFrame[] = [];

function makeStackFrame(id: string): StackTestFrame {
	const el = document.createElement('div');
	el.id = id;
	el.tabIndex = -1;
	const frame = el as unknown as StackTestFrame;
	frame.open = () => {
		if (Window.appendFrame!(frame)) {
			frame.classList.add('open');
			return true;
		}
		return false;
	};
	frame.close = () => {
		if (Window.removeFrame!(frame)) {
			frame.classList.remove('open');
			return true;
		}
		return false;
	};
	frame.closeEventEnabled = true;
	frame.enableAmbient = false;
	setWindowHandle(id, {
		root: el,
		open: frame.open,
		close: frame.close,
		closeEventEnabled: true,
		enableAmbient: false
	});
	document.body.appendChild(el);
	testRegisterElement(windowShellEls, id, frame);
	stackFrames.push(frame);
	return frame;
}

describe('useWindowStore（窗口栈 stack 同步）', () => {
	beforeEach(() => {
		primeWindows({ Layout: stackLayoutMock, Title: stackTitleMock });
		vi.stubGlobal('scrollTo', vi.fn());
		if (!document.getElementById('title')) {
			const title = document.createElement('div');
			title.id = 'title';
			document.body.appendChild(title);
		}
	});

	afterEach(() => {
		window.removeEventListener('keydown', Window.keydown!);
		getWindowStore().syncStack([]);
		getWindowStore().modal = false;
		document.body.style.pointerEvents = '';
		for (const frame of stackFrames) {
			frame.remove();
		}
		stackFrames = [];
		vi.unstubAllGlobals();
	});

	it('windowStateKeys 含 stack', () => {
		expect(windowStateKeys).toContain('stack');
	});

	it('frames.append/remove 直接操作后 stack 同步', () => {
		const store = getWindowStore();
		const a = makeStackFrame('stack-a');
		const b = makeStackFrame('stack-b');
		Window.appendFrame!(a);
		expect(store.stack).toEqual(['stack-a']);
		Window.appendFrame!(b);
		expect(store.stack).toEqual(['stack-a', 'stack-b']);
		Window.removeFrame!(a);
		expect(store.stack).toEqual(['stack-b']);
		Window.removeFrame!(b);
		expect(store.stack).toEqual([]);
	});

	it('Window.open/close 一个真实 frame 后 stack 同步', () => {
		const store = getWindowStore();
		makeStackFrame('real-a');
		makeStackFrame('real-b');
		Window.open!('real-a');
		Window.open!('real-b');
		expect(store.stack).toEqual(['real-a', 'real-b']);
		Window.close!('real-b');
		expect(store.stack).toEqual(['real-a']);
		Window.close!('real-a');
		expect(store.stack).toEqual([]);
	});

	it('isWindowOpen 基于 stack 计算', () => {
		const store = getWindowStore();
		const a = makeStackFrame('open-a');
		expect(store.isWindowOpen('open-a')).toBe(false);
		Window.appendFrame!(a);
		expect(store.isWindowOpen('open-a')).toBe(true);
		expect(store.isWindowOpen('no-such')).toBe(false);
	});

	it('getTopWindowId 返回栈顶 id', () => {
		const store = getWindowStore();
		expect(store.getTopWindowId()).toBe(undefined);
		const a = makeStackFrame('top-a');
		const b = makeStackFrame('top-b');
		Window.appendFrame!(a);
		expect(store.getTopWindowId()).toBe('top-a');
		Window.appendFrame!(b);
		expect(store.getTopWindowId()).toBe('top-b');
		Window.removeFrame!(b);
		expect(store.getTopWindowId()).toBe('top-a');
	});
});
