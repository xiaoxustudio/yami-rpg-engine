import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import EventWindow from '@app/components/tools/Event.vue';
import { EventEditor } from '@app/commands/event-editor.ts';
import { eventEditorNodes } from '@app/composables/editor-window-nodes';
import { ROW_HEIGHT } from '@app/constants/editor.ts';
// 绑定方法由这两个模块挂到 EventEditor 上（应用入口按同样顺序 import）
import '@app/commands/event-editor-initialize.ts';
import '@app/commands/event-editor-commands.ts';
import '@app/commands/event-editor-events.ts';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn(), components: {} }),
	getLocalStore: () => ({ syncState: vi.fn(), components: {} })
}));

const clearNodes = () => {
	for (const key of Object.keys(eventEditorNodes.ids) as Array<
		keyof typeof eventEditorNodes.ids
	>) {
		eventEditorNodes.set(key, null);
	}
};

describe('事件编辑器节点表', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = '';
		EventEditor.list = undefined as unknown as typeof EventEditor.list;
		EventEditor.commandList = undefined as unknown as typeof EventEditor.commandList;
		EventEditor._initialized = false;
		Object.assign(EventEditor, realCommandListHandlers);
		clearNodes();
	});

	/** 各用例会把 handler 换成桩；每个用例前恢复真实实现，避免桩泄漏到后面的用例。 */
	const realCommandListHandlers = {
		commandListChange: EventEditor.commandListChange,
		commandListUpdate: EventEditor.commandListUpdate,
		commandListScroll: EventEditor.commandListScroll
	};

	it('Event.vue 把 7 个元素交出到 eventEditorNodes（键的 id 与元素 id 一致）', async () => {
		const wrapper = mount(EventWindow, { attachTo: document.body });
		await nextTick();

		const missing: string[] = [];
		const mismatched: string[] = [];
		for (const key of Object.keys(eventEditorNodes.ids) as Array<
			keyof typeof eventEditorNodes.ids
		>) {
			const element = eventEditorNodes.get(key);
			const id = eventEditorNodes.ids[key];
			if (!(element instanceof HTMLElement)) {
				missing.push(id);
				continue;
			}
			if (element.id !== id) mismatched.push(`${id} → ${element.id}`);
		}
		expect({ missing, mismatched }).toEqual({ missing: [], mismatched: [] });

		wrapper.unmount();
	});

	it('initialize 从节点表绑定 list / commandList / 两侧 gutter', async () => {
		const wrapper = mount(EventWindow, { attachTo: document.body });
		await nextTick();

		const handlers = [
			'windowLocalize',
			'windowClose',
			'windowClosed',
			'windowResize',
			'listPointerdown',
			'listSelect',
			'listPopup',
			'typeInput',
			'commandListChange',
			'commandListUpdate',
			'commandListScroll'
		] as const;
		for (const name of handlers) {
			(EventEditor as unknown as Record<string, unknown>)[name] = vi.fn();
		}

		EventEditor.initialize!();

		expect(EventEditor.list?.element).toBe(eventEditorNodes.get('openList'));
		expect(EventEditor.commandList).toBe(eventEditorNodes.get('commands'));
		expect(EventEditor.outerGutter).toBe(eventEditorNodes.get('gutterOuter'));
		expect(EventEditor.innerGutter).toBe(eventEditorNodes.get('gutterInner'));

		wrapper.unmount();
	});

	it('initialize 之后 list 上的建项能力可用（旧代码从空注册表取 list，运行期在 createGlobalEventItem 上崩）', async () => {
		const wrapper = mount(EventWindow, { attachTo: document.body });
		await nextTick();

		EventEditor.initialize!();

		const list = EventEditor.list as unknown as {
			createLocalEventItem?: unknown;
			createGlobalEventItem?: unknown;
		};
		// 列表能力在句柄上（元素只作 DOM）：能建项就说明 initialize 拿对了对象
		expect(list).toBeTruthy();
		expect(typeof list.createLocalEventItem).toBe('function');
		expect(typeof list.createGlobalEventItem).toBe('function');

		wrapper.unmount();
	});

	it('命令区滚动：行号槽跟着滚动位置重排（scroll 监听挂在命令列表元素上）', async () => {
		const wrapper = mount(EventWindow, { attachTo: document.body });
		await nextTick();

		// 只替换 initialize 自己会调的那几个；handler 本体保留真实实现，
		// 不然「行号重排」这一层的断言验的是桩。
		for (const name of [
			'windowLocalize',
			'windowClose',
			'windowClosed',
			'windowResize',
			'listPointerdown',
			'listSelect',
			'listPopup',
			'typeInput'
		] as const) {
			(EventEditor as unknown as Record<string, unknown>)[name] = vi.fn();
		}
		const scrollSpy = vi.spyOn(
			EventEditor as unknown as { commandListScroll: () => void },
			'commandListScroll'
		);

		EventEditor.initialize!();

		const list = document.getElementById('event-commands') as HTMLElement & {
			elements?: unknown;
		};
		const outer = document.getElementById('event-commands-gutter-outer') as HTMLElement;
		const inner = document.getElementById('event-commands-gutter-inner') as HTMLElement;
		Object.defineProperty(outer, 'clientHeight', { value: 200, configurable: true });
		list.elements = Object.assign([], {
			versionId: 0,
			count: 40,
			start: -1,
			end: -1,
			head: null,
			foot: null
		});
		EventEditor.resizeGutter!();

		const lineNumbers = (): Array<string | null> =>
			Array.from(inner.querySelectorAll('.event-commands-line-number')).map(
				(node) => node.textContent
			);

		const scrollTo = (top: number): void => {
			Object.defineProperty(list, 'scrollTop', { value: top, configurable: true });
			list.dispatchEvent(new Event('scroll'));
		};

		scrollTo(ROW_HEIGHT * 2);
		expect(scrollSpy).toHaveBeenCalledTimes(1);
		expect(lineNumbers()[0]).toBe(String((ROW_HEIGHT * 2) / ROW_HEIGHT + 1));

		scrollTo(0);
		expect(scrollSpy).toHaveBeenCalledTimes(2);
		expect(lineNumbers()[0]).toBe('1');

		scrollSpy.mockRestore();
		wrapper.unmount();
	});

	it('命令区 change / update 事件同样挂在列表元素上（编辑后标记 changed 依赖它）', async () => {
		const wrapper = mount(EventWindow, { attachTo: document.body });
		await nextTick();

		EventEditor.windowLocalize = vi.fn();
		const changeSpy = vi
			.spyOn(EventEditor as unknown as { commandListChange: () => void }, 'commandListChange')
			.mockImplementation(() => {});
		const updateSpy = vi
			.spyOn(EventEditor as unknown as { commandListUpdate: () => void }, 'commandListUpdate')
			.mockImplementation(() => {});

		EventEditor.initialize!();

		const list = document.getElementById('event-commands') as HTMLElement;
		list.dispatchEvent(new Event('change'));
		list.dispatchEvent(new Event('update'));

		expect(changeSpy).toHaveBeenCalled();
		expect(updateSpy).toHaveBeenCalled();

		changeSpy.mockRestore();
		updateSpy.mockRestore();
		wrapper.unmount();
	});

	it('节点表为空时（未挂载）initialize 不改动既有绑定且不抛错', () => {
		clearNodes();
		const saved = EventEditor.list;
		expect(() => EventEditor.initialize!()).not.toThrow();
		expect(EventEditor.list).toBe(saved);
	});
});
