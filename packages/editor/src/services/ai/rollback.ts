import fs from 'node:fs';
import { Data } from '@app/data/data-object.ts';
import { Directory } from '@app/file/directory-object.ts';
import { File } from '@app/file/file-system-core.ts';
import { FSP } from '@app/services/file-system/fs-bridge.ts';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { emitCustom } from '@app/events/custom-events';
import { Window } from '@app/tools/window-object.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { UI } from '@app/engine/ui/ui-singleton.ts';
import { applyFileOps, readProjectFile, resolveProjectPath } from './file-access.ts';
import type { ProjectActionOp, ProjectActionResult } from './project-actions/types.ts';

interface RollbackAction {
	label: string;
	run: () => void | Promise<void>;
}

interface TurnJournal {
	actions: RollbackAction[];
	warnings: Set<string>;
	captured: Set<string>;
}

export interface RollbackOutcome {
	reverted: number;
	skipped: string[];
	errors: string[];
}

const journals = new Map<string, TurnJournal>();

const clone = <T>(value: T): T =>
	value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

const ENTITY_MAPS: Record<string, string> = {
	actor: 'actors',
	skill: 'skills',
	item: 'items',
	equipment: 'equipments',
	state: 'states',
	trigger: 'triggers',
	event: 'events'
};

const TEXT_FILE_RE =
	/\.(json|actor|skill|item|equip|state|trigger|event|scene|ui|ts|js|mjs|cjs|txt|md|html|css|yaml|yml|xml|csv|ini|toml)$/i;

const ensureJournal = (turnId: string): TurnJournal => {
	let journal = journals.get(turnId);
	if (!journal) {
		journal = { actions: [], warnings: new Set(), captured: new Set() };
		journals.set(turnId, journal);
	}
	return journal;
};

const record = (
	turnId: string,
	key: string,
	label: string,
	run: () => void | Promise<void>
): void => {
	if (!turnId) return;
	const journal = ensureJournal(turnId);
	if (journal.captured.has(key)) return;
	journal.captured.add(key);
	journal.actions.push({ label, run });
};

const warn = (turnId: string, message: string): void => {
	if (!turnId) return;
	ensureJournal(turnId).warnings.add(message);
};

export function hasRollbackChanges(turnId: string): boolean {
	return (journals.get(turnId)?.actions.length ?? 0) > 0;
}

export function clearRollbackJournals(turnIds: string[]): void {
	for (const turnId of turnIds) journals.delete(turnId);
}

export function clearAllRollbackJournals(): void {
	journals.clear();
}

export async function rollbackTurnChanges(turnIds: string[]): Promise<RollbackOutcome> {
	const outcome: RollbackOutcome = { reverted: 0, skipped: [], errors: [] };
	await [...turnIds].reverse().reduce<Promise<void>>(async (chain, turnId) => {
		await chain;
		const journal = journals.get(turnId);
		if (!journal) return;
		outcome.skipped.push(...journal.warnings);
		await journal.actions
			.slice()
			.reverse()
			.reduce<Promise<void>>(async (actionChain, action) => {
				await actionChain;
				try {
					await action.run();
					outcome.reverted++;
				} catch (error) {
					outcome.errors.push(
						`${action.label}：${(error as Error)?.message ?? '未知错误'}`
					);
				}
			}, Promise.resolve());
		journals.delete(turnId);
	}, Promise.resolve());
	return outcome;
}

export function captureEventCommands(turnId: string, item: EventListItem): void {
	if (!turnId) return;
	const key = `event:${item.id}`;
	const journal = ensureJournal(turnId);
	if (journal.captured.has(key)) return;
	const commands = item.commands === null ? null : clone(item.commands);
	const eventName = item.name;
	record(turnId, key, `事件「${eventName}」指令`, () => {
		if (!EventEditor.data?.includes(item)) {
			throw new Error('事件已关闭，重新打开事件后才能撤销该修改');
		}
		item.commands = commands === null ? null : clone(commands);
		item.changed = true;
		if (item.meta) File.planToSave!(item.meta as never);
		EventEditor.openCommandList?.(item);
		emitCustom('datachange', { key: 'events' });
	});
}

const fileKey = (path: string): string => `file:${path}`;

export function captureFiles(turnId: string, paths: string[]): void {
	if (!turnId) return;
	for (const path of paths) {
		const normalized = path.replace(/\\/g, '/').replace(/^\.?\//, '');
		if (!TEXT_FILE_RE.test(normalized)) {
			warn(turnId, `文件 ${normalized} 不是可回退的文本文件`);
			continue;
		}
		const absolute = resolveProjectPath(normalized);
		if (!absolute) {
			warn(turnId, `文件 ${normalized} 不在项目目录内`);
			continue;
		}
		const existed = fs.existsSync(absolute);
		let content = '';
		if (existed) {
			const read = readProjectFile(normalized);
			if (read.content === undefined) {
				warn(turnId, `文件 ${normalized} 无法读取，未记录回退快照`);
				continue;
			}
			content = read.content;
		}
		record(turnId, fileKey(normalized), `文件 ${normalized}`, async () => {
			const results = applyFileOps([
				existed
					? { action: 'write', path: normalized, content }
					: { action: 'delete', path: normalized }
			]);
			const failed = results.find((result) => !result.ok);
			if (failed) throw new Error(failed.message ?? '恢复文件失败');
			await Directory.update?.();
		});
	}
}

const entityData = (type: string): Record<string, Record<string, unknown>> | null => {
	const mapName = ENTITY_MAPS[type];
	if (!mapName) return null;
	return (
		(Data as unknown as Record<string, Record<string, Record<string, unknown>>>)[mapName] ??
		null
	);
};

export function captureEntityData(turnId: string, type: string, id: string): void {
	if (!turnId) return;
	const map = entityData(type);
	const data = map?.[id];
	const meta = Data.manifest?.guidMap?.[id];
	if (!map || !data || !meta) return;
	const snapshot = clone(data);
	record(turnId, `entity:${type}:${id}`, `${type} ${id}`, () => {
		const current = map[id] ?? (map[id] = {});
		for (const key of Object.keys(current)) delete current[key];
		Object.assign(current, clone(snapshot));
		File.planToSave!(meta);
		emitCustom('datachange', { key: ENTITY_MAPS[type] });
	});
}

export function captureEntityRename(turnId: string, type: string, id: string): void {
	if (!turnId) return;
	const meta = Data.manifest?.guidMap?.[id];
	if (!meta?.path) return;
	const oldPath = meta.path;
	record(turnId, `rename:${type}:${id}`, `${type} ${id} 改名`, async () => {
		const current = Data.manifest?.guidMap?.[id];
		if (!current?.path || current.path === oldPath) return;
		if (!File.path) throw new Error('文件系统未就绪');
		const from = File.path(current.path);
		const to = File.path(oldPath);
		if (fs.existsSync(to)) throw new Error(`原路径已被占用：${oldPath}`);
		await FSP.rename(from, to);
		await Directory.update?.();
	});
}

export function captureEntityDelete(turnId: string, _type: string, id: string): void {
	if (!turnId) return;
	const meta = Data.manifest?.guidMap?.[id];
	if (!meta?.path) return;
	captureFiles(turnId, [meta.path]);
}

export function captureCreatedEntity(turnId: string, path: string): void {
	if (!turnId || !path) return;
	record(turnId, `created:${path}`, `新建文件 ${path}`, async () => {
		const file = Directory.getFile?.(path);
		if (file && Directory.deleteFiles) {
			await Directory.deleteFiles([file]);
			await Directory.update?.();
			return;
		}
		const absolute = resolveProjectPath(path);
		if (absolute && fs.existsSync(absolute)) fs.rmSync(absolute, { force: true });
		await Directory.update?.();
	});
}

export function captureAttributes(turnId: string): void {
	if (!turnId) return;
	const attribute = Data.attribute as unknown as { keys?: unknown } | null | undefined;
	if (!attribute?.keys) return;
	const snapshot = clone(attribute.keys);
	record(turnId, 'attributes', '对象属性', () => {
		if (Window.isWindowOpen?.('attribute')) {
			throw new Error('对象属性窗口正在打开，请关闭窗口后重试');
		}
		attribute.keys = clone(snapshot);
		Data.createAttributeContext!();
		File.planToSave!(Data.manifest.project.attribute);
		emitCustom('datachange', { key: 'attribute' });
	});
}

export function finishProjectOp(
	turnId: string,
	op: ProjectActionOp,
	result: ProjectActionResult
): void {
	if (!turnId || !result.ok) return;
	if (op.op === 'entity.create') {
		captureCreatedEntity(turnId, result.message ?? '');
		return;
	}
	if (op.op !== 'object.create' && op.op !== 'object.update' && op.op !== 'object.delete') return;
	const assetType = op.assetType;
	const history = assetType === 'scene' ? Scene.history : UI.history;
	if (!history) {
		warn(turnId, `${assetType === 'scene' ? '场景' : '界面'}编辑器未打开，未记录撤销记录`);
		return;
	}
	const start = history.index;
	if (start < 0) {
		warn(turnId, '对象修改没有产生可撤销记录');
		return;
	}
	const entry = (history as unknown as Record<number, { type?: string }>)[start];
	if (!entry || !String(entry.type ?? '').startsWith('ai-object-')) {
		warn(turnId, '对象修改未匹配到 AI 撤销记录');
		return;
	}
	record(
		turnId,
		`object-history:${assetType}:${start}`,
		assetType === 'scene' ? '场景对象' : '界面对象',
		() => {
			if (history.index !== start) {
				throw new Error('检测到后续撤销或修改，请先在编辑器里处理后再回退');
			}
			history.restore('undo');
		}
	);
}

export function captureProjectOp(turnId: string, op: ProjectActionOp): void {
	if (!turnId) return;
	switch (op.op) {
		case 'entity.update':
			captureEntityData(turnId, op.type, op.id);
			break;
		case 'entity.rename':
			captureEntityRename(turnId, op.type, op.id);
			break;
		case 'entity.delete':
			captureEntityDelete(turnId, op.type, op.id);
			break;
		case 'attribute.create':
		case 'attribute.update':
		case 'attribute.delete':
			captureAttributes(turnId);
			break;
		case 'object.create':
		case 'object.update':
		case 'object.delete':
			break;
		default:
			break;
	}
}
