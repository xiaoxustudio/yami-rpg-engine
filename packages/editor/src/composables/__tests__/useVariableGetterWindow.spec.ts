import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import VariableGetterWindow from '@app/components/tools/VariableGetter.vue';
import { useVariableGetterWindow } from '@app/composables/useVariableGetterWindow';
import { Window } from '@app/tools/window-object.ts';
import { VariableGetter } from '@app/commands/accessors/variable-accessor-window.ts';
import { Attribute } from '@app/attribute/attribute-window.ts';
import { elementDataOf } from '@open-yami/ui-kit';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

const getFrame = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

const makeTarget = (read?: () => unknown) => ({
	dataValue: undefined,
	read,
	input: vi.fn()
});

describe('useVariableGetterWindow（变量访问器窗口 composable：form 状态 + open/confirm/类型切换）', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		Window.open = vi.fn();
		Window.close = vi.fn();
		Window.isWindowOpen = vi.fn(() => false);
	});

	it('open 打开主窗口、解析 read 数据填充 form', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const target = makeTarget(() => ({ type: 'local', key: 'v1' }));
		variableGetter.open(target as never);
		expect(Window.open).toHaveBeenCalledWith('variableGetter');
		expect(variableGetter.form.type).toBe('local');
		expect(variableGetter.form.commonKey).toBe('v1');
		wrapper.unmount();
	});

	it('confirm 经 form 读回值回调并关闭窗口（local 路径）', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const target = makeTarget(() => ({ type: 'local', key: 'v1' }));
		variableGetter.open(target as never);
		variableGetter.form.type = 'local';
		variableGetter.form.commonKey = 'v2';
		variableGetter.confirm();
		expect(target.input).toHaveBeenCalledWith({ type: 'local', key: 'v2' });
		expect(Window.close).toHaveBeenCalledWith('variableGetter');
		wrapper.unmount();
	});

	it('confirm 校验失败（local 空 key）聚焦控件且不回调不关闭', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const target = makeTarget(() => ({ type: 'local', key: 'v1' }));
		variableGetter.open(target as never);
		variableGetter.form.type = 'local';
		variableGetter.form.commonKey = '';
		variableGetter.confirm();
		expect(target.input).not.toHaveBeenCalled();
		expect(Window.close).not.toHaveBeenCalled();
		wrapper.unmount();
	});

	it('类型切换路径：typeWrite 触发 loadPresetKeys（按 filter 解析属性类型）', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const getAttributeItems = vi.fn(() => [{ name: 'HP', value: 'hp' }]);
		Attribute.getAttributeItems = getAttributeItems as never;
		const target = makeTarget(() => ({ type: 'local', key: '' }));
		variableGetter.open(target as never, { filter: 'number' });
		variableGetter.typeWrite({ value: 'actor' } as Event & { value: string });
		expect(getAttributeItems).toHaveBeenCalledWith('actor', 'number');
		variableGetter.typeWrite({ value: 'element' } as Event & { value: string });
		expect(getAttributeItems).toHaveBeenCalledWith('element', 'number');
		wrapper.unmount();
	});

	it('类型控件切换会触发 write 监听并重填属性键列表', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const getAttributeItems = vi.fn(() => [{ name: 'HP', value: 'hp' }]);
		Attribute.getAttributeItems = getAttributeItems as never;
		variableGetter.open(makeTarget(() => ({ type: 'local', key: '' })) as never, {
			filter: 'number'
		});
		const typeEl = document.getElementById('variableGetter-type')!;
		const event = new Event('write') as Event & { value: string };
		event.value = 'actor';
		typeEl.dispatchEvent(event);
		expect(getAttributeItems).toHaveBeenCalledWith('actor', 'number');
		wrapper.unmount();
	});

	it('窗口2（递归叠加）分支：filter object 限制类型集合并解析 element 数据', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		Attribute.getDefAttributeId = vi.fn(() => 'atk') as never;
		const target = makeTarget(() => ({
			type: 'element',
			element: { type: 'trigger' },
			key: 'def'
		}));
		variableGetter.open(target as never, { prefix: 'variableGetter2', filter: 'object' });
		expect(variableGetter.form.type).toBe('element');
		expect(variableGetter.form.element).toEqual({ type: 'trigger' });
		expect(variableGetter.form.presetKey).toBe('def');
		expect(Window.open).toHaveBeenCalledWith('variableGetter2');
		expect(Attribute.getDefAttributeId).toHaveBeenCalledWith('element', 'object');
		wrapper.unmount();
	});

	it('对象属性条件：actor 等 preset 类型在 object 筛选下仍可编辑（属性不按 object 过滤）', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const getAttributeItems = vi.fn(() => [{ name: 'Magic', value: 'magic' }]);
		Attribute.getAttributeItems = getAttributeItems as never;
		const target = makeTarget(() => ({
			type: 'actor',
			actor: { type: 'trigger' },
			key: 'magic'
		}));
		variableGetter.open(target as never, { filter: 'object' });

		expect(variableGetter.form.type).toBe('actor');
		expect(variableGetter.form.presetKey).toBe('magic');
		// preset 属性在对象属性条件下不按 object 过滤，否则 number 属性（魔法值）会被过滤掉
		expect(getAttributeItems).toHaveBeenCalledWith('actor', '');
		const typeEl = document.getElementById('variableGetter-type');
		const typeData = elementDataOf<{ dataItems?: Array<{ value: string }> }>(typeEl!);
		expect(typeData.dataItems?.some((item) => item.value === 'actor')).toBe(true);
		wrapper.unmount();
	});

	it('plugin 输入在回调前包裹 getter 标识（plugin.ts 契约冒烟）', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const target = makeTarget(() => ({ type: 'self' }));
		(target as { isPluginInput?: boolean }).isPluginInput = true;
		variableGetter.open(target as never);
		variableGetter.confirm();
		expect(target.input).toHaveBeenCalledWith({ getter: 'variable', type: 'self' });
		expect(Window.close).toHaveBeenCalledWith('variableGetter');
		expect(VariableGetter.checkDataForPlugin!({ getter: 'variable' })).toBe(true);
		expect(VariableGetter.checkDataForPlugin!({ getter: 'actor' })).toBe(false);
		expect(VariableGetter.createDefaultForPlugin!()).toEqual({
			getter: 'variable',
			type: 'local',
			key: ''
		});
		expect(VariableGetter.isNone!({ key: '' })).toBe(true);
		wrapper.unmount();
	});

	it('closed 事件清除状态，后续 confirm 不再触发', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const target = makeTarget(() => ({ type: 'self' }));
		variableGetter.open(target as never);
		getFrame('variableGetter').dispatchEvent(new CustomEvent('closed'));
		variableGetter.confirm();
		expect(target.input).not.toHaveBeenCalled();
		wrapper.unmount();
	});

	it('legacy VariableGetter.open/confirm 转发 composable 并回调 target.input', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const variableGetter = useVariableGetterWindow();
		const target = makeTarget(() => ({ type: 'local', key: 'v1' }));
		VariableGetter.open!(target as never);
		expect(Window.open).toHaveBeenCalledWith('variableGetter');
		expect(variableGetter.form.type).toBe('local');
		expect(variableGetter.form.commonKey).toBe('v1');
		variableGetter.form.commonKey = 'v2';
		VariableGetter.confirm!();
		expect(target.input).toHaveBeenCalledWith({ type: 'local', key: 'v2' });
		expect(Window.close).toHaveBeenCalledWith('variableGetter');
		wrapper.unmount();
	});

	it('legacy open 在主窗口已打开时叠加打开窗口2', async () => {
		const wrapper = mount(VariableGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		Window.isWindowOpen = vi.fn((id: string) => id === 'variableGetter');
		const target = makeTarget(() => ({ type: 'local', key: 'v1' }));
		VariableGetter.open!(target as never);
		expect(Window.open).toHaveBeenCalledWith('variableGetter2');
		wrapper.unmount();
	});
});
