import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { createAttribute, deleteAttribute, updateAttribute } from '../attributes.ts';

const dataTarget = Data as unknown as Record<string, unknown>;
const original = {
	attribute: dataTarget.attribute,
	manifest: dataTarget.manifest,
	actors: dataTarget.actors,
	skills: dataTarget.skills,
	items: dataTarget.items,
	equipments: dataTarget.equipments,
	states: dataTarget.states,
	triggers: dataTarget.triggers,
	events: dataTarget.events,
	scenes: dataTarget.scenes,
	ui: dataTarget.ui,
	scenePresets: dataTarget.scenePresets,
	uiPresets: dataTarget.uiPresets,
	createAttributeContext: Data.createAttributeContext,
	planToSave: File.planToSave
};

beforeEach(() => {
	dataTarget.attribute = {
		settings: { actor: 'group-actor', skill: 'group-skill' },
		keys: [
			{
				id: 'group-actor',
				class: 'folder',
				name: '角色属性',
				children: [
					{
						id: 'attr-level',
						key: 'level',
						type: 'number',
						name: '等级',
						enum: '',
						note: ''
					},
					{
						id: 'attr-name',
						key: 'name',
						type: 'string',
						name: '名称',
						enum: '',
						note: ''
					}
				]
			},
			{ id: 'group-skill', class: 'folder', name: '技能属性', children: [] }
		]
	};
	dataTarget.manifest = { project: { attribute: { guid: 'attribute' } }, guidMap: {} };
	dataTarget.actors = {};
	dataTarget.skills = {};
	dataTarget.items = {};
	dataTarget.equipments = {};
	dataTarget.states = {};
	dataTarget.triggers = {};
	dataTarget.events = {};
	dataTarget.scenes = {};
	dataTarget.ui = {};
	dataTarget.scenePresets = {};
	dataTarget.uiPresets = {};
	Data.createAttributeContext = vi.fn();
	File.planToSave = vi.fn();
});

afterEach(() => {
	dataTarget.attribute = original.attribute;
	dataTarget.manifest = original.manifest;
	dataTarget.actors = original.actors;
	dataTarget.skills = original.skills;
	dataTarget.items = original.items;
	dataTarget.equipments = original.equipments;
	dataTarget.states = original.states;
	dataTarget.triggers = original.triggers;
	dataTarget.events = original.events;
	dataTarget.scenes = original.scenes;
	dataTarget.ui = original.ui;
	dataTarget.scenePresets = original.scenePresets;
	dataTarget.uiPresets = original.uiPresets;
	Data.createAttributeContext = original.createAttributeContext;
	File.planToSave = original.planToSave;
});

describe('attribute actions', () => {
	it('新建属性并标脏', () => {
		const created = createAttribute({
			op: 'attribute.create',
			group: 'actor',
			key: 'health',
			name: '生命值',
			type: 'number'
		});
		const attribute = dataTarget.attribute as {
			keys: Array<{ id: string; children?: Array<{ key?: string }> }>;
		};
		const group = attribute.keys.find((node) => node.id === 'group-actor');
		expect(group?.children?.some((node) => node.key === 'health')).toBe(true);
		expect(created.id).toBeTruthy();
		expect(Data.createAttributeContext).toHaveBeenCalledTimes(1);
		expect(File.planToSave).toHaveBeenCalledTimes(1);
	});

	it('拒绝重复 key 与未知分组', () => {
		expect(() =>
			createAttribute({
				op: 'attribute.create',
				group: 'actor',
				key: 'level',
				name: '等级',
				type: 'number'
			})
		).toThrow('已存在');
		expect(() =>
			createAttribute({
				op: 'attribute.create',
				group: 'missing',
				key: 'x',
				name: 'X',
				type: 'number'
			})
		).toThrow('未知的对象属性分组');
	});

	it('修改名称与 key', () => {
		const result = updateAttribute({
			op: 'attribute.update',
			id: 'attr-level',
			patch: { name: '等级上限', key: 'maxLevel' }
		});
		expect(result.changed).toEqual(['name', 'key']);
		expect(result.id).toBe('attr-level');
	});

	it('被实体引用时拒绝改类型与删除', () => {
		dataTarget.actors = {
			a1: { name: '主角', attributes: [{ key: 'attr-level', value: 10 }] }
		};
		expect(() =>
			updateAttribute({
				op: 'attribute.update',
				id: 'attr-level',
				patch: { type: 'string' }
			})
		).toThrow('仍被引用');
		expect(() => deleteAttribute({ op: 'attribute.delete', id: 'attr-level' })).toThrow(
			'仍被引用'
		);
	});

	it('未被引用时删除属性', () => {
		const result = deleteAttribute({ op: 'attribute.delete', id: 'attr-level' });
		expect(result.id).toBe('attr-level');
		const attribute = dataTarget.attribute as {
			keys: Array<{ id: string; children?: Array<{ id?: string }> }>;
		};
		const group = attribute.keys.find((node) => node.id === 'group-actor');
		expect(group?.children?.some((node) => node.id === 'attr-level')).toBe(false);
	});
});
