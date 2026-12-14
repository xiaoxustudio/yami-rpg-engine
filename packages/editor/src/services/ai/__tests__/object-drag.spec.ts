import { describe, expect, it } from 'vitest';
import { OBJECT_DRAG_MIME, parseObjectDrag, resolveObjectContextFiles } from '../object-drag.ts';

const transferOf = (payload: unknown): Pick<DataTransfer, 'getData'> => ({
	getData: (type: string) => (type === OBJECT_DRAG_MIME ? JSON.stringify(payload) : '')
});

describe('ai object drag', () => {
	it('解析对象拖拽数据并去重', () => {
		const refs = parseObjectDrag(
			transferOf([
				{
					assetType: 'scene',
					assetId: 'scene-1',
					assetPath: 'Assets/场景.scene',
					kind: 'scene-object',
					id: 'preset-1',
					name: '主角',
					className: 'actor',
					objectPath: ['主角'],
					summary: '场景对象 · actor'
				},
				{
					assetType: 'scene',
					assetId: 'scene-1',
					kind: 'scene-object',
					id: 'preset-1',
					name: '主角'
				}
			])
		);
		expect(refs).toHaveLength(1);
		expect(refs[0]).toMatchObject({ kind: 'scene-object', name: '主角' });
	});

	it('转换为上下文索引条目并保留稳定 key', () => {
		const files = resolveObjectContextFiles([
			{
				assetType: 'ui',
				assetId: 'ui-1',
				assetPath: 'Assets/界面.ui',
				kind: 'ui-element',
				id: 'p1',
				name: '标题'
			}
		]);
		expect(files[0]).toMatchObject({
			path: 'Assets/界面.ui',
			kind: 'ui-element',
			name: '标题'
		});
		expect(files[0].key).toContain('ui-1');
	});

	it('忽略损坏的拖拽数据', () => {
		expect(parseObjectDrag({ getData: () => 'not-json' })).toEqual([]);
		expect(parseObjectDrag({ getData: () => '' })).toEqual([]);
	});
});
