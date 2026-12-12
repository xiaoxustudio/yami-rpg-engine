import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { Data } from '@app/data/data-object.ts';
import {
	correctCommandSelection,
	elementClassOf,
	formatElementCommandGuide,
	selectionErrorOf
} from '@app/services/ai/command-selection.ts';

const cases = Command.cases as unknown as Record<string, unknown>;
const originalPresets = Data.uiPresets;

beforeEach(() => {
	cases.setButton = { fields: [] };
	cases.setText = { fields: [] };
	Data.uiPresets = {
		'p-button': { uiId: 'u1', data: { class: 'button' } },
		'p-text': { uiId: 'u1', data: { class: 'text' } }
	} as never;
});

afterEach(() => {
	Data.uiPresets = originalPresets;
	delete cases.setButton;
	delete cases.setText;
});

describe('元素类型与指令选择', () => {
	it('按钮元素解析为 button 类型', () => {
		expect(elementClassOf({ type: 'by-id', presetId: 'p-button' })).toBe('button');
		expect(elementClassOf({ type: 'trigger' })).toBe('');
	});

	it('按钮的 setText 自动转换为 setButton', () => {
		const result = correctCommandSelection([
			{
				id: 'setText',
				params: {
					element: { type: 'by-id', presetId: 'p-button' },
					properties: [{ key: 'content', value: '你好' }]
				}
			}
		]);
		expect(result[0].id).toBe('setButton');
	});

	it('文本元素的 setButton 自动转换为 setText', () => {
		const result = correctCommandSelection([
			{
				id: 'setButton',
				params: {
					element: { type: 'by-id', presetId: 'p-text' },
					properties: [{ key: 'content', value: '你好' }]
				}
			}
		]);
		expect(result[0].id).toBe('setText');
	});

	it('按钮上无法转换的 setText 属性会给出选择错误', () => {
		const error = selectionErrorOf({
			id: 'setText',
			params: {
				element: { type: 'by-id', presetId: 'p-button' },
				properties: [{ key: 'color', value: 'ffffffff' }]
			}
		});
		expect(error).toContain('setButton');
	});

	it('提示词指南包含按钮与 setText 的区分', () => {
		const text = formatElementCommandGuide();
		expect(text).toContain('## 元素类型与指令选择');
		expect(text).toContain('button 元素：setButton');
		expect(text).toContain('不要用 setText');
	});
});
