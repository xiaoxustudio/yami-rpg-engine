import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Command } from '@app/commands/command-object.ts';
import { Data } from '@app/data/data-object.ts';
import { extractGuids, formatGuidContext, resolveGuid } from '@app/services/ai/guid-index.ts';

const GUID = '102f385c0ceec6cc';
const cases = Command.cases as unknown as Record<string, unknown>;
const originalPresets = Data.uiPresets;
const originalUi = Data.ui;
const originalManifest = Data.manifest;

beforeEach(() => {
	cases.setButton = { fields: [] };
	Data.uiPresets = {
		[GUID]: { uiId: 'ui-file-1', data: { class: 'button', name: '新的游戏' } }
	} as never;
	Data.ui = {
		'ui-file-1': {
			nodes: [
				{
					name: '标题画面',
					presetId: 'root',
					children: [
						{
							name: '按钮窗口',
							presetId: 'window-1',
							children: [{ name: '新的游戏', presetId: GUID }]
						}
					]
				}
			]
		}
	} as never;
	Data.manifest = {
		guidMap: { 'ui-file-1': { path: 'Assets/UI/标题画面/标题画面.ui' } }
	} as never;
});

afterEach(() => {
	Data.uiPresets = originalPresets;
	Data.ui = originalUi;
	Data.manifest = originalManifest;
	delete cases.setButton;
});

describe('GUID 元素索引', () => {
	it('从 ID 提取 16 位 GUID', () => {
		expect(extractGuids('引用 102F385C0CEEC6CC 和 102F385C0CEEC6CC')).toEqual([GUID]);
		expect(extractGuids('没有 id')).toEqual([]);
	});

	it('解析 UI 元素类型、名称、层级与推荐指令', () => {
		const entity = resolveGuid(GUID);
		expect(entity.found).toBe(true);
		expect(entity.kind).toBe('ui-element');
		expect(entity.className).toBe('button');
		expect(entity.name).toBe('新的游戏');
		expect(entity.filePath).toBe('Assets/UI/标题画面/标题画面.ui');
		expect(entity.path).toEqual(['标题画面', '按钮窗口', '新的游戏']);
		expect(entity.commandId).toBe('setButton');
		expect(entity.elementReference).toContain(`"presetId":"${GUID}"`);
	});

	it('文本元素给出可读取的内容属性', () => {
		const textGuid = 'abcdefabcdefabcd';
		Data.uiPresets = {
			...Data.uiPresets,
			[textGuid]: { uiId: 'ui-file-1', data: { class: 'text', name: '标题' } }
		} as never;
		const entity = resolveGuid(textGuid);
		expect(entity.readProperty).toBe('text-content');
		expect(formatGuidContext([textGuid])).toContain('读取内容写法');
		expect(formatGuidContext([textGuid])).toContain('text-content');
	});

	it('格式化给 AI 的对象上下文', () => {
		const text = formatGuidContext([GUID]);
		expect(text).toContain('## 本次输入直接引用的对象');
		expect(text).toContain('UI 元素');
		expect(text).toContain('元素引用写法');
		expect(text).toContain('推荐指令：setButton');
	});

	it('未知 ID 不臆造类型', () => {
		const entity = resolveGuid('ffffffffffffffff');
		expect(entity.found).toBe(false);
		expect(entity.kind).toBe('unknown');
		const text = formatGuidContext(['ffffffffffffffff']);
		expect(text).toContain('未在项目中找到对应对象');
	});
});
