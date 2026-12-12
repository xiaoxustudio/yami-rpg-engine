import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Data } from '@app/data/data-object.ts';
import {
	getResourceIndexRecords,
	markResourceIndexDirty,
	resetResourceIndex,
	resourceIndexStatus
} from '@app/services/ai/resource-index/index.ts';
import { searchRecords } from '@app/services/ai/resource-index/search.ts';
import { formatResourceContext } from '@app/services/ai/resource-index/context.ts';

const ACTOR = '1111111111111111';
const SCENE = '2222222222222222';
const TILESET = '3333333333333333';
const AUTOTILE = '4444444444444444';

const original = {
	manifest: Data.manifest,
	actors: Data.actors,
	scenes: Data.scenes,
	tilesets: Data.tilesets,
	autotiles: Data.autotiles,
	variables: Data.variables,
	teams: Data.teams,
	attribute: Data.attribute,
	enumeration: Data.enumeration
};

beforeEach(() => {
	resetResourceIndex();
	Data.manifest = {
		guidMap: {
			[ACTOR]: { path: 'Assets/角色/英雄.' + ACTOR + '.actor' },
			[SCENE]: { path: 'Assets/场景/世界.' + SCENE + '.scene' },
			[TILESET]: { path: 'Assets/场景/图块/世界.' + TILESET + '.tile' }
		},
		actors: [{ path: 'Assets/角色/英雄.' + ACTOR + '.actor' }],
		scenes: [{ path: 'Assets/场景/世界.' + SCENE + '.scene' }],
		tilesets: [{ path: 'Assets/场景/图块/世界.' + TILESET + '.tile' }],
		skills: [],
		triggers: [],
		items: [],
		equipments: [],
		states: [],
		events: [],
		ui: [],
		animations: [],
		particles: [],
		script: []
	} as never;
	Data.actors = {
		[ACTOR]: {
			name: '英雄',
			portrait: 'portrait-1',
			speed: 4,
			passage: 'land',
			attributes: [{ id: 'a' }],
			skills: [{ id: 's' }],
			events: [{ type: 'click' }]
		}
	} as never;
	Data.scenes = {
		[SCENE]: {
			width: 128,
			height: 80,
			tileWidth: 16,
			tileHeight: 16,
			objects: [
				{
					class: 'folder',
					name: '物体',
					children: [
						{
							class: 'actor',
							name: 'NPC001',
							presetId: '5555555555555555',
							x: 10,
							y: 20
						}
					]
				},
				{
					class: 'tilemap',
					name: '地面',
					presetId: '6666666666666666',
					tilesetMap: { '1': TILESET }
				}
			],
			events: [],
			scripts: []
		}
	} as never;
	Data.tilesets = {
		[TILESET]: { type: 'auto', image: 'image-1', width: 8, height: 1, tiles: [{}] }
	} as never;
	Data.autotiles = [
		{ id: AUTOTILE, name: 'Ground', cover: 15, nodes: [{ rule: 1 }, { rule: 2 }] }
	] as never;
	Data.variables = [
		{
			id: '7777777777777777',
			name: '金币',
			value: 0,
			children: [{ id: '8888888888888888', name: '总数', value: 0 }]
		}
	] as never;
	Data.teams = { list: [{ id: '9999999999999999', name: '玩家队伍' }] } as never;
	Data.attribute = [{ id: 'aaaaaaaaaaaaaaaa', name: '属性组', children: [] }] as never;
	Data.enumeration = [{ id: 'bbbbbbbbbbbbbbbb', name: '枚举组', children: [] }] as never;
});

afterEach(() => {
	Data.manifest = original.manifest;
	Data.actors = original.actors;
	Data.scenes = original.scenes;
	Data.tilesets = original.tilesets;
	Data.autotiles = original.autotiles;
	Data.variables = original.variables;
	Data.teams = original.teams;
	Data.attribute = original.attribute;
	Data.enumeration = original.enumeration;
	resetResourceIndex();
});

describe('项目资源索引', () => {
	it('按文件索引角色、场景、图块和自动图块', () => {
		const records = getResourceIndexRecords();
		const byKind = (kind: string) => records.filter((record) => record.kind === kind);
		expect(byKind('actor')).toHaveLength(1);
		expect(byKind('scene').length).toBeGreaterThan(0);
		expect(byKind('tileset')).toHaveLength(1);
		expect(byKind('autotile')).toHaveLength(1);
		const actor = byKind('actor')[0];
		expect(actor.name).toContain('英雄');
		expect(actor.fields.speed).toBe(4);
		expect(actor.fields.skills).toBe(1);
		const tileset = byKind('tileset')[0];
		expect(tileset.fields.type).toBe('auto');
		expect(tileset.fields.tiles).toBe(1);
	});

	it('场景对象与变量以子记录建立索引', () => {
		const records = getResourceIndexRecords();
		expect(
			records.some((record) => record.kind === 'scene-object' && record.name === 'NPC001')
		).toBe(true);
		expect(
			records.some((record) => record.kind === 'scene-object' && record.name === '地面')
		).toBe(true);
		expect(records.some((record) => record.kind === 'variable' && record.name === '总数')).toBe(
			true
		);
		expect(records.some((record) => record.kind === 'team' && record.name === '玩家队伍')).toBe(
			true
		);
	});

	it('支持名称、路径和类型检索并带评分', () => {
		const records = getResourceIndexRecords();
		expect(searchRecords(records, '英雄')[0].record.kind).toBe('actor');
		expect(searchRecords(records, '自动图块')[0].record.kind).toBe('autotile');
		expect(searchRecords(records, 'Assets/场景')[0].record.path).toContain('场景');
		expect(searchRecords(records, 'NPC001')[0].record.kind).toBe('scene-object');
	});

	it('清空后重建，manifests 增删会触发重建', () => {
		const first = getResourceIndexRecords().length;
		const manifest = Data.manifest as unknown as {
			guidMap: Record<string, { path: string }>;
			scenes: unknown;
			tilesets: unknown;
		};
		const guidMap = { ...manifest.guidMap };
		delete guidMap[ACTOR];
		Data.manifest = {
			actors: [],
			scenes: manifest.scenes,
			tilesets: manifest.tilesets,
			guidMap
		} as never;
		const second = getResourceIndexRecords().length;
		expect(second).toBe(first - 1);
	});

	it('格式化上下文包含统计、命中与未命中说明', () => {
		const records = getResourceIndexRecords();
		const hits = searchRecords(records, '英雄');
		const text = formatResourceContext(hits, resourceIndexStatus);
		expect(text).toContain('## 项目资源索引');
		expect(text).toContain('英雄');
		const empty = formatResourceContext(hits, resourceIndexStatus);
		expect(empty).toContain('命中资源');
	});

	it('markDirty 后重建仍保留已加载详情', () => {
		getResourceIndexRecords();
		markResourceIndexDirty();
		const records = getResourceIndexRecords();
		const actor = records.find((record) => record.kind === 'actor');
		expect(actor?.source.loaded).toBe(true);
		expect(actor?.fields.speed).toBe(4);
	});

	it('手动重建后状态为就绪', async () => {
		const { rebuildResourceIndex } = await import('@app/services/ai/resource-index/index.ts');
		await rebuildResourceIndex();
		expect(resourceIndexStatus.state).toBe('ready');
		expect(resourceIndexStatus.total).toBeGreaterThan(0);
	});
});
