import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { Data } from '@app/data/data-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { Window } from '@app/tools/window-object.ts';
import {
	captureAttributes,
	captureEntityData,
	captureEventCommands,
	clearAllRollbackJournals,
	hasRollbackChanges,
	rollbackTurnChanges
} from '../rollback.ts';

const originalData = EventEditor.data;
const originalOpen = EventEditor.openCommandList;
const originalPlan = File.planToSave;
const originalAttribute = Data.attribute;
const originalManifest = Data.manifest;
const originalActors = Data.actors;
const originalIsWindowOpen = Window.isWindowOpen;
const originalCreateAttributeContext = Data.createAttributeContext;

const makeItem = (): EventListItem =>
	({
		id: 'event-1',
		name: 'demo',
		commands: [{ id: 'showText', params: { text: 'old' } }],
		meta: { guid: 'event-1', path: 'Assets/demo.event' },
		changed: false
	}) as unknown as EventListItem;

beforeEach(() => {
	clearAllRollbackJournals();
	EventEditor.openCommandList = vi.fn() as never;
	File.planToSave = vi.fn();
	Window.isWindowOpen = () => false;
});

afterEach(() => {
	clearAllRollbackJournals();
	EventEditor.data = originalData;
	EventEditor.openCommandList = originalOpen;
	File.planToSave = originalPlan;
	Data.attribute = originalAttribute;
	Data.manifest = originalManifest;
	Data.actors = originalActors;
	Window.isWindowOpen = originalIsWindowOpen;
	Data.createAttributeContext = originalCreateAttributeContext;
});

describe('AI rollback journal', () => {
	it('记录并恢复事件指令快照', async () => {
		const item = makeItem();
		EventEditor.data = [item];
		captureEventCommands('turn-1', item);
		expect(hasRollbackChanges('turn-1')).toBe(true);
		item.commands = [{ id: 'showText', params: { text: 'new' } }] as never;

		const outcome = await rollbackTurnChanges(['turn-1']);
		expect(outcome.reverted).toBe(1);
		expect(outcome.errors).toEqual([]);
		expect(item.commands).toEqual([{ id: 'showText', params: { text: 'old' } }]);
		expect(item.changed).toBe(true);
		expect(EventEditor.openCommandList).toHaveBeenCalledWith(item);
		expect(File.planToSave).toHaveBeenCalled();
		expect(hasRollbackChanges('turn-1')).toBe(false);
	});

	it('事件已关闭时跳过并返回错误', async () => {
		const item = makeItem();
		EventEditor.data = [item];
		captureEventCommands('turn-2', item);
		EventEditor.data = null;
		const outcome = await rollbackTurnChanges(['turn-2']);
		expect(outcome.reverted).toBe(0);
		expect(outcome.errors[0]).toContain('事件已关闭');
	});

	it('多轮按逆序恢复', async () => {
		const first = makeItem();
		const second = makeItem();
		second.id = 'event-2';
		EventEditor.data = [first, second];
		captureEventCommands('turn-a', first);
		captureEventCommands('turn-b', second);
		first.commands = [{ id: 'showText', params: { text: 'a' } }] as never;
		second.commands = [{ id: 'showText', params: { text: 'b' } }] as never;

		const outcome = await rollbackTurnChanges(['turn-a', 'turn-b']);
		expect(outcome.reverted).toBe(2);
		expect(first.commands).toEqual([{ id: 'showText', params: { text: 'old' } }]);
		expect(second.commands).toEqual([{ id: 'showText', params: { text: 'old' } }]);
	});

	it('恢复实体数据与对象属性定义', async () => {
		const attribute = { settings: {}, keys: [{ id: 'attr-1', name: '等级' }] };
		Data.attribute = attribute as never;
		Data.createAttributeContext = vi.fn();
		Data.manifest = {
			guidMap: { actor1: { guid: 'actor1', path: 'Assets/a.actor' } },
			project: { attribute: { guid: 'attribute' } }
		} as never;
		Data.actors = { actor1: { speed: 4 } } as never;

		captureAttributes('turn-attr');
		captureEntityData('turn-attr', 'actor', 'actor1');
		attribute.keys = [{ id: 'attr-2', name: '新属性' }];
		Data.actors.actor1.speed = 8;

		const outcome = await rollbackTurnChanges(['turn-attr']);
		expect(outcome.errors).toEqual([]);
		expect(attribute.keys[0]).toMatchObject({ id: 'attr-1', name: '等级' });
		expect(Data.actors.actor1.speed).toBe(4);
		expect(Data.createAttributeContext).toHaveBeenCalled();
	});
});
