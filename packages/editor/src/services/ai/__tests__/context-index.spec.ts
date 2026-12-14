import { afterEach, describe, expect, it, vi } from 'vitest';
import { Data } from '@app/data/data-object.ts';
import {
	ASSET_DRAG_MIME,
	formatContextIndex,
	parseAssetDragPaths,
	resolveContextFile
} from '../context-index.ts';

vi.mock('../resource-index/index.ts', () => ({
	getResourceIndexRecords: () => []
}));

const originalManifest = Data.manifest;

afterEach(() => {
	Data.manifest = originalManifest;
});

const transferOf = (payload: unknown): Pick<DataTransfer, 'getData'> => ({
	getData: (type: string) => (type === ASSET_DRAG_MIME ? JSON.stringify(payload) : '')
});

describe('ai context index', () => {
	it('解析拖拽路径并跳过文件夹与重复项', () => {
		const paths = parseAssetDragPaths(
			transferOf({
				paths: ['Assets/角色/主角.actor', 'Assets/角色/主角.actor', 'Assets/角色'],
				folders: ['Assets/角色']
			})
		);
		expect(paths).toEqual(['Assets/角色/主角.actor']);
	});

	it('拒绝无法解析的拖拽数据', () => {
		expect(parseAssetDragPaths({ getData: () => 'not-json' })).toEqual([]);
		expect(parseAssetDragPaths({ getData: () => '' })).toEqual([]);
	});

	it('从 manifest 回退解析文件信息', () => {
		Data.manifest = {
			guidMap: {
				a1: {
					path: 'Assets/角色/主角.actor',
					file: { basename: '主角', type: 'actor' }
				}
			}
		} as never;
		const file = resolveContextFile('Assets\\角色\\主角.actor');
		expect(file).toMatchObject({
			path: 'Assets/角色/主角.actor',
			id: 'a1',
			kind: 'actor',
			name: '主角'
		});
	});

	it('格式化上下文索引并带出摘要与读取提示', () => {
		const text = formatContextIndex([
			{
				path: 'Assets/角色/主角.actor',
				id: 'a1',
				kind: 'actor',
				name: '主角',
				summary: '主角的属性与技能'
			}
		]);
		expect(text).toContain('用户上下文索引');
		expect(text).toContain('Assets/角色/主角.actor');
		expect(text).toContain('主角的属性与技能');
		expect(text).toContain('yami-query');
		expect(formatContextIndex([])).toBe('');
	});
});
