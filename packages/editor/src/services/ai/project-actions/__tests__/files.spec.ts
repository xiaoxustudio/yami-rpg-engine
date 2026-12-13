import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { findEntityMeta, updateEntity } from '../files.ts';

const dataTarget = Data as unknown as Record<string, unknown>;
const original = {
	manifest: dataTarget.manifest,
	actors: dataTarget.actors,
	attribute: dataTarget.attribute,
	planToSave: File.planToSave
};

beforeEach(() => {
	dataTarget.manifest = {
		guidMap: {
			a1: {
				guid: 'a1',
				path: 'Assets/角色/主角.a1.actor',
				file: { type: 'actor', promise: null }
			}
		}
	};
	dataTarget.actors = {
		a1: {
			speed: 4,
			clip: [0, 0, 64, 64],
			attributes: [],
			events: []
		}
	};
	dataTarget.attribute = {
		settings: { actor: 'group-actor' },
		keys: [
			{
				id: 'group-actor',
				children: [
					{ id: 'attr-number', key: 'level', type: 'number' },
					{ id: 'attr-string', key: 'title', type: 'string' }
				]
			}
		]
	};
	File.planToSave = vi.fn();
});

afterEach(() => {
	dataTarget.manifest = original.manifest;
	dataTarget.actors = original.actors;
	dataTarget.attribute = original.attribute;
	File.planToSave = original.planToSave;
});

describe('updateEntity', () => {
	it('更新已有字段与对象属性并标脏', async () => {
		const result = await updateEntity({
			op: 'entity.update',
			type: 'actor',
			id: 'a1',
			patch: { speed: 6 },
			attributes: [{ key: 'attr-number', value: 10 }]
		});
		const actors = dataTarget.actors as Record<string, Record<string, unknown>>;
		expect(actors.a1.speed).toBe(6);
		expect(actors.a1.attributes).toEqual([{ key: 'attr-number', value: 10 }]);
		expect(result.changed).toEqual(['speed', 'attributes']);
		expect(File.planToSave).toHaveBeenCalledTimes(1);
	});

	it('拒绝未知字段', async () => {
		await expect(
			updateEntity({
				op: 'entity.update',
				type: 'actor',
				id: 'a1',
				patch: { unknownField: 1 }
			})
		).rejects.toThrow('字段不存在');
	});

	it('拒绝直接修改 commands', async () => {
		await expect(
			updateEntity({
				op: 'entity.update',
				type: 'actor',
				id: 'a1',
				patch: { commands: [] }
			})
		).rejects.toThrow('yami-commands');
	});

	it('拒绝改 guid 与 name', async () => {
		await expect(
			updateEntity({ op: 'entity.update', type: 'actor', id: 'a1', patch: { guid: 'x' } })
		).rejects.toThrow('guid');
		await expect(
			updateEntity({ op: 'entity.update', type: 'actor', id: 'a1', patch: { name: 'x' } })
		).rejects.toThrow('entity.rename');
	});

	it('校验对象属性的类型与 id', async () => {
		await expect(
			updateEntity({
				op: 'entity.update',
				type: 'actor',
				id: 'a1',
				attributes: [{ key: 'attr-number', value: 'text' }]
			})
		).rejects.toThrow('数字');
		await expect(
			updateEntity({
				op: 'entity.update',
				type: 'actor',
				id: 'a1',
				attributes: [{ key: 'missing', value: 1 }]
			})
		).rejects.toThrow('未知的对象属性');
	});

	it('类型不匹配的字段被拒绝', async () => {
		await expect(
			updateEntity({
				op: 'entity.update',
				type: 'actor',
				id: 'a1',
				patch: { speed: 'fast' }
			})
		).rejects.toThrow('数字');
	});

	it('按 id 与类型查找实体', () => {
		expect(findEntityMeta('actor', 'a1')).not.toBeNull();
		expect(findEntityMeta('skill', 'a1')).toBeNull();
		expect(findEntityMeta('actor', 'missing')).toBeNull();
	});
});
