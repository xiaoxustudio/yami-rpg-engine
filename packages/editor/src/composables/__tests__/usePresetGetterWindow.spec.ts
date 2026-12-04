import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import LightGetterWindow from '@app/components/tools/LightGetter.vue';
import ObjectGetterWindow from '@app/components/tools/ObjectGetter.vue';
import {
	useLightGetterWindow,
	useObjectGetterWindow
} from '@app/composables/usePresetGetterWindow';
import { Window } from '@app/tools/window-object.ts';
import { LightGetter, ObjectGetter } from '@app/commands/accessors/preset-accessor-factory.ts';
import { controlApi } from '@app/__tests__/control-api';
import { elementDataOf } from '@ui-kit';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

vi.mock('@app/composables/usePresetObjectWindow', () => ({
	usePresetObjectWindow: () => ({
		getDefaultPresetId: vi.fn(() => 'preset-1')
	}),
	PresetObject: {
		getDefaultPresetId: vi.fn(() => 'preset-1'),
		buildNodes: vi.fn(),
		open: vi.fn(),
		confirm: vi.fn(),
		initialize: vi.fn()
	}
}));

interface ControlEl extends HTMLElement {
	write(value: unknown): void;
	read(): unknown;
}

const getControl = (id: string): ControlEl => controlApi(id) as unknown as ControlEl;

const makeTarget = (read?: () => unknown) => ({
	dataValue: undefined,
	read,
	input: vi.fn()
});

describe('usePresetGetterWindow（preset 工厂：lightGetter/objectGetter composable + 转发层）', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		Window.open = vi.fn();
		Window.close = vi.fn();
	});

	it('legacy LightGetter.open 解析 variable 数据填充 form 与控件，confirm 校验并回调关闭', async () => {
		const wrapper = mount(LightGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const target = makeTarget(() => ({
			type: 'variable',
			variable: { type: 'local', key: 'v1' }
		}));
		LightGetter.open!(target as never);
		expect(Window.open).toHaveBeenCalledWith('lightGetter');
		const lightGetter = useLightGetterWindow();
		expect(lightGetter.form.type).toBe('variable');
		expect(lightGetter.form.variable).toEqual({ type: 'local', key: 'v1' });
		expect(getControl('lightGetter-type').read()).toBe('variable');
		expect(getControl('lightGetter-variable').read()).toEqual({ type: 'local', key: 'v1' });
		getControl('lightGetter-variable').write({ type: 'local', key: 'v2' });
		LightGetter.confirm!({} as Event);
		expect(target.input).toHaveBeenCalledWith({
			type: 'variable',
			variable: { type: 'local', key: 'v2' }
		});
		expect(Window.close).toHaveBeenCalledWith('lightGetter');
		wrapper.unmount();
	});

	it('confirm 校验失败（by-id 空 presetId）聚焦控件且不回调不关闭', async () => {
		const wrapper = mount(LightGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const target = makeTarget(() => ({ type: 'by-id', presetId: 'preset-1' }));
		LightGetter.open!(target as never);
		getControl('lightGetter-type').write('by-id');
		getControl('lightGetter-presetId').write('');
		LightGetter.confirm!({} as Event);
		expect(target.input).not.toHaveBeenCalled();
		expect(Window.close).not.toHaveBeenCalled();
		wrapper.unmount();
	});

	it('confirm 校验失败（variable 空 key）聚焦控件且不回调', async () => {
		const wrapper = mount(LightGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const target = makeTarget(() => ({
			type: 'variable',
			variable: { type: 'local', key: 'v1' }
		}));
		LightGetter.open!(target as never);
		getControl('lightGetter-type').write('variable');
		getControl('lightGetter-variable').write({ type: 'local', key: '' });
		LightGetter.confirm!({} as Event);
		expect(target.input).not.toHaveBeenCalled();
		expect(Window.close).not.toHaveBeenCalled();
		wrapper.unmount();
	});

	it('ObjectGetter 独立单例：open/confirm trigger 路径回调并关闭', async () => {
		const wrapper = mount(ObjectGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const target = makeTarget(() => ({ type: 'trigger' }));
		ObjectGetter.open!(target as never);
		expect(Window.open).toHaveBeenCalledWith('objectGetter');
		const objectGetter = useObjectGetterWindow();
		expect(objectGetter.form.type).toBe('trigger');
		ObjectGetter.confirm!({} as Event);
		expect(target.input).toHaveBeenCalledWith({ type: 'trigger' });
		expect(Window.close).toHaveBeenCalledWith('objectGetter');
		wrapper.unmount();
	});

	it('类型下拉拿到 items（不是原始值），并按类型隐藏无关行', async () => {
		const wrapper = mount(ObjectGetterWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();

		const selectEl = document.getElementById('objectGetter-type') as HTMLElement;
		const items = elementDataOf<{ dataItems?: Array<{ value: string }> }>(selectEl).dataItems;
		expect(items?.map((item) => item.value)).toEqual([
			'trigger',
			'latest',
			'by-id',
			'variable'
		]);

		const presetEl = document.getElementById('objectGetter-presetId') as HTMLElement;
		const variableEl = document.getElementById('objectGetter-variable') as HTMLElement;
		const typeControl = getControl('objectGetter-type');

		typeControl.write('trigger');
		expect(presetEl.style.display).toBe('none');
		expect(variableEl.style.display).toBe('none');

		typeControl.write('by-id');
		expect(presetEl.style.display).not.toBe('none');
		expect(variableEl.style.display).toBe('none');

		typeControl.write('variable');
		expect(variableEl.style.display).not.toBe('none');
		expect(presetEl.style.display).toBe('none');
		wrapper.unmount();
	});
});
