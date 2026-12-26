import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandSchema } from '@app/commands/schema.ts';
import { commandCases } from '@app/commands/command-registry.ts';
import { Command } from '@app/commands/command-object.ts';
import { Window } from '@app/tools/window-object.ts';
import { runtimeRegistryState, setRuntimeTemplate } from '@app/plugins/runtime-bridge';

/**
 * 回归：双击编辑链路不得静默吞掉。
 * 构造 `CommandSchema.edit` 的 target 桩；`point` 为 null 时模拟拿不到选区位置。
 */
const makeTarget = (point: { x: number; y: number } | null) => ({
	scrollAndResize: vi.fn(),
	getSelectionPosition: () => point,
	save: vi.fn()
});

describe('CommandSchema.edit / open：双击编辑链路不得静默吞掉', () => {
	beforeEach(() => {
		Window.open = vi.fn();
		Window.close = vi.fn();
		Window.setPositionMode = vi.fn();
		Window.absolutePos = { x: 0, y: 0 };
		setRuntimeTemplate('');
		runtimeRegistryState.commands = [];
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});

	it('内置指令：定位点拿不到（getSelectionPosition 为 null）也照样开窗并灌参数', () => {
		commandCases.probeBuiltin = new CommandSchema({
			name: 'probeBuiltin',
			fields: [{ key: 'x', default: 0 }]
		});
		CommandSchema.edit(
			makeTarget(null) as never,
			{
				id: 'probeBuiltin',
				params: { x: 7 }
			} as never
		);
		expect(Window.open).toHaveBeenCalledWith('probeBuiltin');
	});

	it('脚本指令：参数 > 0 但没有指令名表（commandNameMap 为空）时也开窗', () => {
		const id = 'customProbe';
		runtimeRegistryState.commands = [
			{
				id,
				title: 'Custom Probe',
				parameters: [{ key: 'count', type: 'number' }]
			}
		] as never;
		const load = vi.fn();
		(Command as unknown as { custom: unknown }).custom = { load, commandNameMap: null };

		CommandSchema.edit(makeTarget({ x: 1, y: 2 }) as never, { id, params: {} } as never);

		expect(Window.open).toHaveBeenCalledWith('scriptCommand');
		expect(load).toHaveBeenCalledWith(id, {});
	});

	it('脚本指令：没有参数 ⇒ 无可编辑内容（不抛错、给出提示）', () => {
		const id = 'paramlessProbe';
		runtimeRegistryState.commands = [{ id, title: 'Paramless Probe', parameters: [] }] as never;
		expect(() =>
			CommandSchema.edit(makeTarget({ x: 1, y: 2 }) as never, { id, params: {} } as never)
		).not.toThrow();
		expect(Window.open).not.toHaveBeenCalledWith('scriptCommand');
	});

	it('未知 id：不抛错、给出提示', () => {
		runtimeRegistryState.commands = [];
		expect(() =>
			CommandSchema.edit(
				makeTarget({ x: 1, y: 2 }) as never,
				{
					id: 'nopeProbe',
					params: {}
				} as never
			)
		).not.toThrow();
		expect(Window.open).not.toHaveBeenCalled();
	});

	it('开窗只把活动行滚进视口（alter），不跳到指令块开头', () => {
		commandCases.probeScrollMode = new CommandSchema({
			name: 'probeScrollMode',
			fields: [{ key: 'x', default: 0 }]
		});
		const target = makeTarget({ x: 10, y: 20 });

		CommandSchema.edit(target as never, { id: 'probeScrollMode', params: { x: 1 } } as never);

		expect(target.scrollAndResize).toHaveBeenCalledWith('alter');
	});
});
