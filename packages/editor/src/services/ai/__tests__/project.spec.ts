import { afterEach, describe, expect, it } from 'vitest';
import { Data } from '@app/data/data-object.ts';
import { buildProjectIndex, findActorDetail } from '@app/services/ai/project.ts';

const data = Data as unknown as {
	manifest: unknown;
	variables: unknown;
	actors: unknown;
};

const originalManifest = data.manifest;
const originalVariables = data.variables;
const originalActors = data.actors;

afterEach(() => {
	data.manifest = originalManifest;
	data.variables = originalVariables;
	data.actors = originalActors;
});

describe('project index', () => {
	it('从 manifest 与变量树构建索引', () => {
		data.manifest = {
			actors: [{ guid: 'a1', file: { basename: '主角' } }],
			events: [{ guid: 'e1', file: { basename: '初始化' } }]
		};
		data.variables = [{ name: '金币', children: [{ name: '数量' }] }, { name: '章节' }];
		const index = buildProjectIndex();
		expect(index.actors).toEqual([{ id: 'a1', name: '主角' }]);
		expect(index.events).toEqual(['初始化']);
		expect(index.variables).toEqual(['金币', '数量', '章节']);
	});

	it('manifest 缺失时返回空索引', () => {
		data.manifest = null;
		data.variables = null;
		const index = buildProjectIndex();
		expect(index.actors).toEqual([]);
		expect(index.variables).toEqual([]);
		expect(index.events).toEqual([]);
	});
});

describe('findActorDetail', () => {
	it('按名称找到角色并汇总字段', () => {
		data.manifest = { actors: [{ guid: 'a1', file: { basename: '主角' } }] };
		data.actors = { a1: { animationId: 'idle', sprites: [{ id: 's1' }, { id: 's2' }] } };
		const detail = findActorDetail('主角');
		expect(detail).toContain('主角');
		expect(detail).toContain('a1');
		expect(detail).toContain('animationId: idle');
		expect(detail).toContain('s1, s2');
	});

	it('未找到时返回 null', () => {
		data.manifest = { actors: [] };
		expect(findActorDetail('不存在')).toBeNull();
	});
});
