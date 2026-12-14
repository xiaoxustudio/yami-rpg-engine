import { describe, expect, it } from 'vitest';
import { parseProjectActions } from '../registry.ts';

const block = (value: unknown): string => '```yami-project\n' + JSON.stringify(value) + '\n```';

describe('parseProjectActions', () => {
	it('解析新建、修改、改名、删除操作', () => {
		const text = [
			'先读一下目标文件。',
			block({
				ops: [
					{ op: 'entity.create', type: 'actor', name: 'NPC 商人', fields: { speed: 4 } },
					{
						op: 'entity.update',
						type: 'actor',
						id: 'a1',
						patch: { speed: 5 },
						attributes: [{ key: 'attr-1', value: 10 }]
					},
					{ op: 'entity.rename', type: 'event', id: 'e1', name: '新事件' },
					{ op: 'entity.delete', type: 'item', id: 'i1' }
				]
			}),
			'完成。'
		].join('\n');
		const result = parseProjectActions(text);
		expect(result.errors).toEqual([]);
		expect(result.body).not.toContain('yami-project');
		expect(result.body).toContain('先读一下目标文件。');
		expect(result.body).toContain('完成。');
		expect(result.proposal?.ops).toHaveLength(4);
		expect(result.proposal?.ops[0]).toMatchObject({ op: 'entity.create', type: 'actor' });
	});

	it('拒绝未知类型与空名称', () => {
		const result = parseProjectActions(
			block({
				ops: [
					{ op: 'entity.create', type: 'monster', name: 'x' },
					{ op: 'entity.create', type: 'actor', name: '  ' }
				]
			})
		);
		expect(result.proposal).toBeNull();
		expect(result.errors.length).toBe(2);
	});

	it('拒绝空更新与未知操作', () => {
		const result = parseProjectActions(
			block({
				ops: [
					{ op: 'entity.update', type: 'actor', id: 'a1' },
					{ op: 'entity.duplicate', type: 'actor', id: 'a1' }
				]
			})
		);
		expect(result.proposal).toBeNull();
		expect(result.errors.join('\n')).toContain('至少需要 patch 或 attributes');
	});

	it('非法 JSON 给出错误且保留正文', () => {
		const result = parseProjectActions('正文\n```yami-project\n{ bad json\n```');
		expect(result.body).toBe('正文');
		expect(result.proposal).toBeNull();
		expect(result.errors[0]).toContain('JSON');
	});

	it('解析对象属性与场景/UI 对象操作', () => {
		const result = parseProjectActions(
			block({
				ops: [
					{
						op: 'attribute.create',
						group: 'actor',
						key: 'level',
						name: '等级',
						type: 'number'
					},
					{ op: 'attribute.update', id: 'a1', patch: { name: '新名称' } },
					{ op: 'attribute.delete', id: 'a2' },
					{
						op: 'object.create',
						assetType: 'scene',
						assetId: 's1',
						class: 'actor',
						x: 1,
						y: 2
					},
					{
						op: 'object.update',
						assetType: 'ui',
						assetId: 'u1',
						presetId: 'p1',
						patch: { 'transform.x': 1 }
					},
					{ op: 'object.delete', assetType: 'scene', assetId: 's1', presetId: 'p2' }
				]
			})
		);
		expect(result.errors).toEqual([]);
		expect(result.proposal?.ops).toHaveLength(6);
		expect(result.proposal?.ops[0]).toMatchObject({
			op: 'attribute.create',
			group: 'actor',
			type: 'number'
		});
		expect(result.proposal?.ops[3]).toMatchObject({ op: 'object.create', class: 'actor' });
	});

	it('拒绝非法的属性类型与对象资源类型', () => {
		const result = parseProjectActions(
			block({
				ops: [
					{
						op: 'attribute.create',
						group: 'actor',
						key: 'x',
						name: 'X',
						type: 'object'
					},
					{
						op: 'object.delete',
						assetType: 'image',
						assetId: 'a1',
						presetId: 'p1'
					}
				]
			})
		);
		expect(result.proposal).toBeNull();
		expect(result.errors.join('\n')).toContain('boolean/number/string/enum');
	});

	it('没有操作块时原样返回', () => {
		const result = parseProjectActions(' 你好 ');
		expect(result.body).toBe('你好');
		expect(result.proposal).toBeNull();
		expect(result.errors).toEqual([]);
	});
});
