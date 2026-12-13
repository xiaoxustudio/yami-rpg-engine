import { emitCustom } from '@app/events/custom-events';
import { EventEditor } from '@app/commands/event-editor.ts';
import { getOpenEventItem } from '@app/services/ai/context.ts';
import { createEntity, deleteEntity, renameEntity, updateEntity } from './files.ts';
import type { ProjectActionOp, ProjectActionProposal, ProjectActionResult } from './types.ts';

const opLabel = (op: ProjectActionOp): string => {
	switch (op.op) {
		case 'entity.create':
			return `${op.type} ${op.name}`;
		case 'entity.update':
			return `${op.type} ${op.id}`;
		case 'entity.rename':
			return `${op.type} ${op.id}`;
		case 'entity.delete':
			return `${op.type} ${op.id}`;
	}
};

const dataKeyOf = (op: ProjectActionOp): string => {
	switch (op.type) {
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
	}
};

export async function executeProjectActions(
	proposal: ProjectActionProposal
): Promise<{ results: ProjectActionResult[] }> {
	const results: ProjectActionResult[] = [];
	let stopped = false;
	await proposal.ops.reduce<Promise<void>>(async (chain, op) => {
		await chain;
		if (stopped) return;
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
					break;
				}
				case 'entity.rename': {
					const path = await renameEntity(op);
					results.push({ op: op.op, target, ok: true, message: path });
					break;
				}
				case 'entity.delete': {
					const opened = getOpenEventItem();
					const openIds = EventEditor.data?.map((item) => item.id) ?? [];
					if (op.type === 'event' && (opened?.id === op.id || openIds.includes(op.id))) {
						throw new Error('请先在事件窗口关闭该事件');
					}
					const path = await deleteEntity(op);
					results.push({ op: op.op, target, ok: true, message: path });
					break;
				}
			}
			emitCustom('datachange', { key: dataKeyOf(op) });
		} catch (error) {
			stopped = true;
			results.push({
				op: op.op,
				target,
				ok: false,
				message: (error as Error).message
			});
		}
	}, Promise.resolve());
	return { results };
}
