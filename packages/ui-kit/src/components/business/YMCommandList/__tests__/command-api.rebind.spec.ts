import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMCommandList from '@ui-kit/components/business/YMCommandList/YMCommandList.vue';
import {
	commandListPrototype,
	rebindCommandListApi,
	type CommandListApiOptions
} from '@ui-kit/components/business/YMCommandList/command-api';
import { elementDataOf } from '@ui-kit/utils/element-data';

/**
 * 原地热更的地基：`rebindCommandListApi` 必须
 *   1. 重绑 own 成员（`windowPointermove` 等被 bind 成自有属性）；
 *   2. 精确移除旧监听、重挂一份新监听；
 *   3. **不动**编辑状态（data / elements / scrollTop / 选区）。
 */
class MockHistory {
	save(): void {}
	restore(): void {}
	canUndo(): boolean {
		return false;
	}
	canRedo(): boolean {
		return false;
	}
}

const makeOptions = (): CommandListApiOptions =>
	({
		command: {
			parse: (item: Record<string, unknown>) => [
				{ color: 'normal' },
				{ text: String(item.id) }
			],
			fetchVariables: () => [],
			insert: vi.fn(),
			edit: vi.fn(),
			parseUnlinkedId: (id: string) => id,
			colorizeCodeLines: vi.fn()
		},
		clipboard: { write: vi.fn(), read: () => [], has: () => false },
		commandHistory: MockHistory as unknown as CommandListApiOptions['commandHistory'],
		localize: { language: 'zh-CN', get: (k: string) => k, createGetter: () => (k: string) => k }
	}) as unknown as CommandListApiOptions;

interface ListenerRefs {
	scroll: EventListener;
	focus: EventListener;
	blur: EventListener;
	keydown: EventListener;
	pointerdown: EventListener;
	pointerup: EventListener;
	variableChange: EventListener;
}

type ListElement = HTMLElement & {
	write(data: unknown[]): void;
	select(start: number, end?: number): void;
	update(): void;
	elements: { count: number };
	windowPointermove: (event: PointerEvent) => void;
};

const mountList = async (): Promise<ListElement> => {
	const wrapper = mount(YMCommandList, { props: { options: makeOptions() } });
	const el = wrapper.element as unknown as ListElement;
	Object.defineProperty(el, 'clientHeight', { value: 200, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 200, configurable: true });
	Object.defineProperty(el, 'scrollTop', { value: 0, configurable: true, writable: true });
	(el as unknown as { scroll: () => void }).scroll = () => {};
	await nextTick();
	return el;
};

const refsOf = (el: HTMLElement): ListenerRefs =>
	elementDataOf<{ commandListListeners?: ListenerRefs }>(el).commandListListeners!;

describe('rebindCommandListApi（命令列表原地热更）', () => {
	beforeEach(() => {
		document.body.innerHTML = '';
	});

	it('own 成员重绑到新实现，监听换新一份，编辑状态不变', async () => {
		const el = await mountList();
		el.write([
			{ id: 'a', params: {} },
			{ id: 'b', params: {} }
		] as never);
		await nextTick();
		await nextTick();

		// 模拟"滚到一半、选中一行"
		Object.defineProperty(el, 'scrollTop', { value: 20, configurable: true, writable: true });
		el.select(1);
		const before = {
			data: (el as unknown as { data: unknown }).data,
			count: el.elements.count,
			scrollTop: el.scrollTop,
			start: elementDataOf<{ start?: number | null }>(el).start,
			end: elementDataOf<{ end?: number | null }>(el).end
		};
		const oldRefs = refsOf(el);
		const oldPointermove = el.windowPointermove;
		const removeSpy = vi.spyOn(el, 'removeEventListener');
		const windowRemoveSpy = vi.spyOn(window, 'removeEventListener');

		// 模拟新模块：原型方法被替换（热更后的新实现）
		const originalMove = commandListPrototype.windowPointermove;
		const originalResize = commandListPrototype.resize;
		const nextMove = vi.fn();
		const nextResize = vi.fn();
		commandListPrototype.windowPointermove = nextMove as never;
		commandListPrototype.resize = nextResize as never;

		rebindCommandListApi(el);

		// 旧监听全部被精确移除（同引用）
		for (const key of [
			'scroll',
			'focus',
			'blur',
			'keydown',
			'pointerdown',
			'pointerup'
		] as const) {
			expect(
				removeSpy.mock.calls.some(([, listener]) => listener === oldRefs[key]),
				`旧监听必须按同一引用移除：${key}`
			).toBe(true);
		}
		expect(
			windowRemoveSpy.mock.calls.some(([, listener]) => listener === oldRefs.variableChange),
			'旧 window variablechange 监听必须移除'
		).toBe(true);

		// 新监听按"新实现"重挂（resize 已被替换成新函数）
		const nextRefs = refsOf(el);
		expect(nextRefs).not.toBe(oldRefs);
		expect(nextRefs.scroll).toBe(nextResize);
		expect(nextRefs.scroll).not.toBe(oldRefs.scroll);
		expect(nextRefs.variableChange).not.toBe(oldRefs.variableChange);

		// own 成员重绑到"新实现"
		expect(el.windowPointermove).not.toBe(oldPointermove);
		el.windowPointermove(new PointerEvent('pointermove'));
		expect(nextMove).toHaveBeenCalledTimes(1);

		// 编辑状态原样
		expect({
			data: (el as unknown as { data: unknown }).data,
			count: el.elements.count,
			scrollTop: el.scrollTop,
			start: elementDataOf<{ start?: number | null }>(el).start,
			end: elementDataOf<{ end?: number | null }>(el).end
		}).toEqual(before);

		commandListPrototype.windowPointermove = originalMove;
		commandListPrototype.resize = originalResize;
		removeSpy.mockRestore();
		windowRemoveSpy.mockRestore();

		// 重绑后仍能正常重画
		el.update();
		await nextTick();
		expect(el.querySelectorAll('.command-item').length).toBeGreaterThan(0);
	});
});
