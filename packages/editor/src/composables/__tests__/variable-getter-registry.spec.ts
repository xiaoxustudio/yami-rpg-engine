import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestElementRegistry } from '@app/__tests__/test-registry';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import VariableGetter from '@app/components/tools/VariableGetter.vue';
import VariableGetter2 from '@app/components/tools/VariableGetter2.vue';
import {
	provideVariableGetterControls,
	useVariableGetterWindow
} from '@app/composables/useVariableGetterWindow';
const composableEls = createTestElementRegistry();
import { Window } from '@app/tools/window-object.ts';
import { Attribute } from '@app/attribute/attribute-window.ts';
import { EventEditor } from '@app/commands/event-editor.ts';
import { TextSuggestion } from '@app/commands/text-tip.ts';
import { elementDataOf } from '@app/utils/element-data';
import { controlApi } from '@app/__tests__/control-api';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

const VARIABLE_GETTER_IDS = [
	'variableGetter-type',
	'variableGetter-actor',
	'variableGetter-skill',
	'variableGetter-state',
	'variableGetter-equipment',
	'variableGetter-item',
	'variableGetter-element',
	'variableGetter-common-key',
	'variableGetter-preset-key',
	'variableGetter-global-key'
];

const VARIABLE_GETTER2_IDS = [
	'variableGetter2-type',
	'variableGetter2-element',
	'variableGetter2-common-key',
	'variableGetter2-preset-key',
	'variableGetter2-global-key'
];

/** 控件按 id 从 DOM 取：迁移后窗口交的是控件表，注册表里已经没有它们了。 */
const byId = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
	document.getElementById(id) as T | null;

/** `loadItems` 现在只从组件实例上拿，stub 也要装在实例的 defineExpose 上。 */
const loadItemsOf = (id: string): ReturnType<typeof vi.fn> => {
	const control = controlApi<{ loadItems?: (items: unknown[]) => void }>(id);
	const spy = vi.fn();
	control.loadItems = spy;
	return spy;
};

const makeTarget = (read?: () => unknown) => ({ dataValue: undefined, read, input: vi.fn() });

describe('变量访问器窗口的控件交接', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		document.body.innerHTML = '';
		Window.open = vi.fn();
		Window.close = vi.fn();
		Window.isWindowOpen = vi.fn(() => false);
	});

	it('VariableGetter.vue 的 10 个控件不再进注册表，但都在 DOM 里', async () => {
		const wrapper = mount(VariableGetter, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		for (const id of VARIABLE_GETTER_IDS) {
			expect(composableEls.get(id), `${id} 不该再登记`).toBeFalsy();
			expect(byId(id), `${id} 模板里应存在`).toBeTruthy();
		}
		expect(VARIABLE_GETTER_IDS).toHaveLength(10);

		wrapper.unmount();
	});

	it('VariableGetter2.vue 的 5 个控件不再进注册表，但都在 DOM 里', async () => {
		const wrapper = mount(VariableGetter2, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		for (const id of VARIABLE_GETTER2_IDS) {
			expect(composableEls.get(id), `${id} 不该再登记`).toBeFalsy();
			expect(byId(id), `${id} 模板里应存在`).toBeTruthy();
		}

		wrapper.unmount();
	});

	it('initialize 的 relate 目标取自窗口控件表（local → common-key 控件句柄）', async () => {
		const wrapper = mount(VariableGetter, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		// 方法只在实例上：桩要打在能力对象上
		const typeApi = controlApi('variableGetter-type') as unknown as {
			enableHiddenMode(): { relate(cases: unknown[]): void };
		};
		const relate = vi.fn();
		typeApi.enableHiddenMode = () => ({ relate });

		useVariableGetterWindow().initialize();

		expect(relate).toHaveBeenCalledTimes(1);
		const cases = relate.mock.calls[0][0] as Array<{ case: string; targets: unknown[] }>;
		const local = cases.find((c) => c.case === 'local');
		const localTarget = local?.targets[0] as { setRelatedVisible?: unknown } | undefined;
		expect(localTarget).not.toBeInstanceOf(HTMLElement);
		expect(typeof localTarget?.setRelatedVisible).toBe('function');
		const actor = cases.find((c) => c.case === 'actor');
		const actorTargets = actor?.targets as Array<{ setRelatedVisible?: unknown }>;
		expect(actorTargets).toHaveLength(2);
		expect(typeof actorTargets[0]?.setRelatedVisible).toBe('function');
		expect(typeof actorTargets[1]?.setRelatedVisible).toBe('function');

		wrapper.unmount();
	});

	it('open 经窗口控件表把类型选项写进控件（链路有效，不是静默 no-op）', async () => {
		const wrapper = mount(VariableGetter, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		const loadItems = loadItemsOf('variableGetter-type');
		useVariableGetterWindow().open(makeTarget(() => ({ type: 'local', key: 'v1' })) as never);

		expect(loadItems).toHaveBeenCalledTimes(1);
		const items = loadItems.mock.calls[0][0] as Array<{ value: string }>;
		expect(items.map((item) => item.value)).toContain('local');
		expect(items.map((item) => item.value)).toContain('element');

		wrapper.unmount();
	});

	it('变量列表按活动命令的命名空间过滤（活动行下标读元素数据）', async () => {
		const wrapper = mount(VariableGetter, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		const namespaceCommand = {
			id: 'registerEvent',
			params: { namespace: 'ns', operation: 'register' }
		};
		const otherCommand = {
			id: 'registerEvent',
			params: { namespace: 'other', operation: 'register' }
		};
		const globalEntry = { name: 'g1', type: 'number', command: null };
		const namespaceEntry = { name: 'n1', type: 'number', command: namespaceCommand };
		const otherEntry = { name: 'o1', type: 'number', command: otherCommand };

		const rows = [] as unknown as HTMLElement[] & { count?: number };
		rows.count = 2;
		rows[0] = { dataKey: true, dataIndent: 0, dataItem: otherCommand } as never;
		rows[1] = { dataKey: true, dataIndent: 0, dataItem: namespaceCommand } as never;

		const commandList = document.createElement('div') as HTMLElement & {
			read?: () => unknown;
			varList?: unknown[];
		};
		commandList.read = () => true;
		commandList.varList = [globalEntry, namespaceEntry, otherEntry];
		Object.assign(commandList, { elements: rows });
		elementDataOf<{ active?: number | null }>(commandList).active = 1;
		EventEditor.commandList = commandList as never;

		const window = useVariableGetterWindow();
		window.initialize();
		window.open(makeTarget(() => ({ type: 'local', key: '' })) as never);

		const commonKey = byId('variableGetter-common-key') as HTMLElement;
		commonKey.dispatchEvent(new Event('focus'));
		const items = TextSuggestion.data ?? [];

		expect(items.map((item) => item.name)).toEqual(['n1']);

		wrapper.unmount();
	});

	it('窗口2 分支只碰 variableGetter2 前缀的控件（两个窗口互不串台）', async () => {
		const wrapper = mount(VariableGetter2, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		const loadItems2 = loadItemsOf('variableGetter2-type');
		Attribute.getDefAttributeId = vi.fn(() => 'atk') as never;
		Attribute.getAttributeItems = vi.fn(() => [{ name: 'ATK', value: 'atk' }]) as never;

		useVariableGetterWindow().open(makeTarget(() => ({ type: 'local', key: '' })) as never, {
			prefix: 'variableGetter2',
			filter: 'object'
		});

		expect(loadItems2).toHaveBeenCalledTimes(1);
		expect(byId('variableGetter-type')).toBe(null);

		wrapper.unmount();
	});

	it('控件表为空时 initialize / open 安全 no-op（不再有按 id 的隐式回退）', () => {
		provideVariableGetterControls('variableGetter', () => ({}));
		provideVariableGetterControls('variableGetter2', () => ({}));
		const variableGetter = useVariableGetterWindow();
		expect(() => variableGetter.initialize()).not.toThrow();
		expect(() =>
			variableGetter.open(makeTarget(() => ({ type: 'local', key: 'v1' })) as never)
		).not.toThrow();
	});
});
