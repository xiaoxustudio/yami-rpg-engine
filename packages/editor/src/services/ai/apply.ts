import { toCommandData } from './proposal.ts';
import type { CommandProposal } from './types.ts';

export interface CommandListLike {
	insertCommandsAt(anchor: number, commands: unknown[], position?: 'before' | 'after'): number[];
}

export interface ApplyOptions {
	list: CommandListLike | null;
	eventId: string;
	rev: string;
	lineCount: number;
}

export type ApplyOutcome =
	| { ok: true; range: number[] }
	| {
			ok: false;
			code: 'no-list' | 'conflict' | 'wrong-event' | 'empty';
			message: string;
	  };

export function applyProposal(proposal: CommandProposal, options: ApplyOptions): ApplyOutcome {
	if (!options.list) {
		return { ok: false, code: 'no-list', message: '命令列表未就绪' };
	}
	if (proposal.eventId !== options.eventId) {
		return { ok: false, code: 'wrong-event', message: '提案属于其他事件' };
	}
	if (proposal.rev !== options.rev) {
		return { ok: false, code: 'conflict', message: '事件已在提问后被修改' };
	}
	const lastLine = Math.max(0, options.lineCount - 1);
	const anchor = proposal.targetLine > 0 ? Math.min(proposal.targetLine - 1, lastLine) : lastLine;
	const range = options.list.insertCommandsAt(anchor, toCommandData(proposal.commands), 'after');
	if (!Array.isArray(range) || range.length === 0) {
		return { ok: false, code: 'empty', message: '插入位置不可用' };
	}
	return { ok: true, range };
}
