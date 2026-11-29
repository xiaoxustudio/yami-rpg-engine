import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import SetNumberOperandWindow from '@app/components/tools/SetNumberOperand.vue';
import { useNumberOperandSchema } from '@app/composables/useNumberOperandSchema';
import type { NumberOperandData } from '@app/composables/useNumberOperandSchema';
import {
	getSetNumberOperandBridge,
	type SetNumberOperandBridge
} from '@app/composables/set-number-operand-bridge';

const NumberOperand = useNumberOperandSchema();
import { VariableGetter } from '@app/commands/accessors/variable-accessor-window.ts';
import { Window } from '@app/tools/window-object.ts';
import { Enum } from '@app/enum/enum-window.ts';
import { Data } from '@app/data/data-object.ts';
import { controlApi } from '@app/__tests__/control-api';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

const getFrame = (): SetNumberOperandBridge => {
	const bridge = getSetNumberOperandBridge();
	if (!bridge) throw new Error('setNumber-operand 桥未登记（窗口未挂载？）');
	return bridge;
};

describe('setNumber-operand 窗口表单桥接（Vue 双向绑定迁移回归）', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		VariableGetter.isNone = (variable: { key: string }) => variable.key === '';
		Window.open = vi.fn();
		Window.close = vi.fn();
		Enum.getStringItems = vi.fn(() => []) as never;
		Enum.getDefStringId = vi.fn(() => 'id0') as never;
		Data.teams = { list: [{ id: 'team0' }] } as never;
		NumberOperand.target = { start: 0, save: vi.fn() } as never;
	});

	it('缺少 operation 时给默认值：首个操作数是赋值操作 set，其余是 add（不出现 null）', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const frame = getFrame();
		NumberOperand.target = { start: 0, save: vi.fn() } as never;
		NumberOperand.open!({ type: 'constant', value: 0 } as never);
		const operation = controlApi('setNumber-operation') as { read?: () => unknown } | null;
		expect(operation?.read?.()).toBe('set');

		NumberOperand.target = { start: 1, save: vi.fn() } as never;
		NumberOperand.open!({ type: 'constant', value: 0 } as never);
		expect(frame.getForm().operation).toBe('add');
		wrapper.unmount();
	});

	it('窗口关闭时通过控件 api 调用 restore（元素上已无方法）', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const operation = controlApi('setNumber-operation') as {
			restore?: () => void;
		} | null;
		expect(typeof operation?.restore).toBe('function');
		const restore = vi.spyOn(operation as { restore: () => void }, 'restore');
		const frameEl = document.getElementById('setNumber-operand');
		frameEl?.dispatchEvent(new Event('closed'));
		expect(restore).toHaveBeenCalledTimes(1);
		wrapper.unmount();
	});

	it('模块桥登记 setForm/getForm，setForm 写入控件 DOM', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const frame = getFrame();
		expect(typeof frame.setForm).toBe('function');
		expect(typeof frame.getForm).toBe('function');
		frame.setForm({
			operation: 'add',
			operandType: 'math',
			mathMethod: 'round',
			mathMin: 3,
			mathMax: 9,
			stringSearch: 'abc',
			cooldownKey: 'id0'
		});
		await wrapper.vm.$nextTick();
		const form = frame.getForm();
		expect(form.operation).toBe('add');
		expect(form.operandType).toBe('math');
		expect(form.mathMethod).toBe('round');
		expect(form.mathMin).toBe(3);
		expect(form.mathMax).toBe(9);
		expect(form.stringSearch).toBe('abc');
		expect(form.cooldownKey).toBe('id0');
		wrapper.unmount();
	});

	it('控件值变更在 getForm 时读回（SelectBox/CustomBox/NumberVar/TextBox）', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		const frame = getFrame();
		controlApi<{ input(value: unknown): void }>('setNumber-operand-type').input('variable');
		controlApi<{ input(value: unknown): void }>('setNumber-operand-common-variable').input({
			type: 'local',
			key: 'score'
		});
		controlApi<{ write(value: number): void }>('setNumber-operand-list-index').write(4);
		controlApi<{ write(value: string): void }>('setNumber-operand-script').write('run()');
		await wrapper.vm.$nextTick();
		const form = frame.getForm();
		expect(form.operandType).toBe('variable');
		expect(form.commonVariable).toEqual({ type: 'local', key: 'score' });
		expect(form.listIndex).toBe(4);
		expect(form.script).toBe('run()');
		wrapper.unmount();
	});

	it('NumberOperand.open 经 setForm 填充表单（含 index 0 的 operation 暂存分支）', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		NumberOperand.open!({
			operation: 'add',
			type: 'constant',
			value: 7
		} as unknown as NumberOperandData);
		await wrapper.vm.$nextTick();
		expect(Window.open).toHaveBeenCalledWith('setNumber-operand');
		const form = getFrame().getForm();
		expect(form.operation).toBe('add');
		expect(form.operandType).toBe('constant');
		expect(form.constantValue).toBe(7);
		wrapper.unmount();
	});

	it('NumberOperand.save 经 getForm 保存（constant/math/other 各类型）', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		NumberOperand.open!({
			operation: 'add',
			type: 'constant',
			value: 7
		} as unknown as NumberOperandData);
		await wrapper.vm.$nextTick();
		expect(NumberOperand.save!()).toEqual({
			operation: 'add',
			type: 'constant',
			value: 7
		});
		expect(Window.close).toHaveBeenCalledWith('setNumber-operand');
		NumberOperand.open!({
			operation: 'add',
			type: 'math',
			method: 'round',
			variable: { type: 'local', key: 'x' },
			decimals: 2
		} as unknown as NumberOperandData);
		await wrapper.vm.$nextTick();
		expect(NumberOperand.save!()).toEqual({
			operation: 'add',
			type: 'math',
			method: 'round',
			variable: { type: 'local', key: 'x' },
			decimals: 2
		});
		NumberOperand.open!({
			operation: 'add',
			type: 'other',
			data: 'actor-count',
			teamId: 'team0'
		} as unknown as NumberOperandData);
		await wrapper.vm.$nextTick();
		expect(NumberOperand.save!()).toEqual({
			operation: 'add',
			type: 'other',
			data: 'actor-count',
			teamId: 'team0'
		});
		wrapper.unmount();
	});

	it('save 校验失败时返回 undefined 且不关闭窗口', async () => {
		const wrapper = mount(SetNumberOperandWindow, { attachTo: document.body });
		await wrapper.vm.$nextTick();
		NumberOperand.open!({
			operation: 'add',
			type: 'variable',
			variable: { type: 'local', key: '' }
		} as unknown as NumberOperandData);
		await wrapper.vm.$nextTick();
		expect(NumberOperand.save!()).toBeUndefined();
		expect(Window.close).not.toHaveBeenCalled();
		wrapper.unmount();
	});
});
