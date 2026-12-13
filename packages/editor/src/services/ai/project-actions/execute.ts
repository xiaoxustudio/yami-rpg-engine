import { emitCustom } from '@app/events/custom-events';
import { EventEditor } from '@app/commands/event-editor.ts';
import { Window } from '@app/tools/window-object.ts';
import { getInspectorStore } from '@app/stores/inspector';
import { getOpenEventItem } from '@app/services/ai/context.ts';
import type { FileMeta } from '@app/data/metadata-manifest.ts';
import { createAttribute, deleteAttribute, updateAttribute } from './attributes.ts';
import { createEntity, deleteEntity, findEntityMeta, renameEntity, updateEntity } from './files.ts';
import { createObject, deleteObject, updateObject } from './objects.ts';
import type {
	ProjectActionExecutionResult,
	ProjectActionOp,
	ProjectActionProposal,
	ProjectActionResult,
	ProjectActionWait
} from './types.ts';

const opLabel = (op: ProjectActionOp): string => {
	switch (op.op) {
		case 'entity.create':
			return `${op.type} ${op.name}`;
		case 'entity.update':
		case 'entity.rename':
		case 'entity.delete':
			return `${op.type} ${op.id}`;
		case 'attribute.create':
			return `attribute ${op.key}`;
		case 'attribute.update':
		case 'attribute.delete':
			return `attribute ${op.id}`;
		case 'object.create':
			return `${op.assetType} ${op.class}`;
		case 'object.update':
		case 'object.delete':
			return `${op.assetType} ${op.presetId}`;
	}
};

const entityDataKey = (type: string): string => {
	switch (type) {
		case 'actor':
			return 'actors';
		case 'skill':
			return 'skills';
		case 'item':
			return 'items';
		case 'equipment':
			return 'equipments';
		case 'state':
			return 'states';
		case 'trigger':
			return 'triggers';
		case 'event':
			return 'events';
		default:
			return 'events';
	}
};

const dataKeyOf = (op: ProjectActionOp): string => {
	if (
		op.op === 'attribute.create' ||
		op.op === 'attribute.update' ||
		op.op === 'attribute.delete'
	) {
		return 'attribute';
	}
	if (op.op === 'object.create' || op.op === 'object.update' || op.op === 'object.delete') {
		return op.assetType === 'scene' ? 'scenes' : 'ui';
	}
	return entityDataKey(op.type);
};

const refreshInspectorFor = (meta: FileMeta): void => {
	const store = getInspectorStore();
	const current = store.getMeta() as { guid?: string } | null;
	if (current?.guid === meta.guid) store.refresh();
};

const preflight = (op: ProjectActionOp, index: number): ProjectActionWait | null => {
	if (
		op.op === 'entity.delete' &&
		op.type === 'event' &&
		Window.isWindowOpen?.('event') === true
	) {
		const opened = getOpenEventItem();
		const openIds = EventEditor.data?.map((item) => item.id) ?? [];
		if (opened?.id === op.id || openIds.includes(op.id)) {
			return {
				kind: 'close-event',
				opIndex: index,
				id: op.id,
				name: opened?.name ?? op.id,
				reason: '事件正在事件窗口打开'
			};
		}
	}
	if (
		(op.op === 'attribute.create' ||
			op.op === 'attribute.update' ||
			op.op === 'attribute.delete') &&
		Window.isWindowOpen?.('attribute')
	) {
		return {
			kind: 'close-attribute',
			opIndex: index,
			id: 'attribute',
			name: '对象属性窗口',
			reason: '对象属性窗口正在打开，AI 修改会与窗口内的未保存内容冲突'
		};
	}
	return null;
};

export async function executeProjectActions(
	proposal: ProjectActionProposal,
	options: {
		startIndex?: number;
		results?: ProjectActionResult[];
		onBeforeOp?: (op: ProjectActionOp, index: number) => void;
		onAfterOp?: (op: ProjectActionOp, index: number, result: ProjectActionResult) => void;
	} = {}
): Promise<ProjectActionExecutionResult> {
	const results: ProjectActionResult[] = [...(options.results ?? [])];
	const startIndex = options.startIndex ?? 0;
	const state: { wait: ProjectActionWait | null; stopped: boolean } = {
		wait: null,
		stopped: false
	};
	await proposal.ops.slice(startIndex).reduce<Promise<void>>(async (chain, op, offset) => {
		await chain;
		if (state.stopped) return;
		const index = startIndex + offset;
		const wait = preflight(op, index);
		if (wait) {
			state.wait = wait;
			state.stopped = true;
			return;
		}
		try {
			options.onBeforeOp?.(op, index);
		} catch {
			void 0;
		}
		const target = opLabel(op);
		try {
			switch (op.op) {
				case 'entity.create': {
					const created = await createEntity(op);
					results.push({ op: op.op, target, ok: true, message: created.path });
					break;
				}
				case 'entity.update': {
					const updated = await updateEntity(op);
					results.push({
						op: op.op,
						target,
						ok: true,
						message: updated.changed.join(', ')
					});
					const meta = findEntityMeta(op.type, op.id);
					if (meta) refreshInspectorFor(meta);
					break;
				}
				case 'entity.rename': {
					const path = await renameEntity(op);
					results.push({ op: op.op, target, ok: true, message: path });
					const meta = findEntityMeta(op.type, op.id);
					if (meta) refreshInspectorFor(meta);
					break;
				}
				case 'entity.delete': {
					const path = await deleteEntity(op);
					results.push({ op: op.op, target, ok: true, message: path });
					break;
				}
				case 'attribute.create': {
					const created = createAttribute(op);
					results.push({ op: op.op, target, ok: true, message: created.id });
					break;
				}
				case 'attribute.update': {
					const updated = updateAttribute(op);
					results.push({
						op: op.op,
						target,
						ok: true,
						message: updated.changed.join(', ')
					});
					break;
				}
				case 'attribute.delete': {
					const deleted = deleteAttribute(op);
					results.push({ op: op.op, target, ok: true, message: deleted.id });
					break;
				}
				case 'object.create': {
					const created = await createObject(op);
					results.push({ op: op.op, target, ok: true, message: created.presetId });
					break;
				}
				case 'object.update': {
					const updated = await updateObject(op);
					results.push({
						op: op.op,
						target,
						ok: true,
						message: updated.changed.join(', ')
					});
					break;
				}
				case 'object.delete': {
					const deleted = await deleteObject(op);
					results.push({ op: op.op, target, ok: true, message: deleted.presetId });
					break;
				}
			}
			emitCustom('datachange', { key: dataKeyOf(op) });
			const result = results[results.length - 1];
			if (result) {
				try {
					options.onAfterOp?.(op, index, result);
				} catch {
					void 0;
				}
			}
		} catch (error) {
			state.stopped = true;
			results.push({
				op: op.op,
				target,
				ok: false,
				message: (error as Error).message
			});
		}
	}, Promise.resolve());
	if (state.wait) return { status: 'waiting', results, wait: state.wait };
	return { status: 'done', results };
}
