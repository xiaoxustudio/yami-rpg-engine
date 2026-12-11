import fs from 'node:fs';
import path from 'node:path';
import { FSP } from '@app/services/file-system/fs-bridge.ts';
import { GlobalPath } from '@app/utils/config.ts';
import type { ChatMessage } from './types.ts';

const SESSION_DIR = 'ai-sessions';
const SESSION_VERSION = 1;
const MAX_FILE_BYTES = 4 * 1024 * 1024;

export interface StoredSession {
	version: number;
	id: string;
	title: string;
	project: string;
	messages: ChatMessage[];
	createdAt: number;
	updatedAt: number;
}

export interface SessionFileOptions {
	base?: string;
}

const rootOf = (options: SessionFileOptions): string =>
	path.join(options.base ?? GlobalPath, SESSION_DIR);

const safeIdOf = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128);

const fileOf = (id: string, options: SessionFileOptions): string =>
	path.join(rootOf(options), `${safeIdOf(id)}.json`);

const ensureDir = async (dir: string): Promise<void> => {
	await fs.promises.mkdir(dir, { recursive: true });
};

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

const num = (value: unknown): number =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;

const normalizeMessages = (value: unknown): ChatMessage[] => {
	if (!Array.isArray(value)) return [];
	const messages: ChatMessage[] = [];
	for (const raw of value) {
		if (raw === null || typeof raw !== 'object') continue;
		const record = raw as Record<string, unknown>;
		const role = record.role === 'user' || record.role === 'assistant' ? record.role : '';
		if (!role) continue;
		const content = str(record.content);
		const proposal =
			record.proposal && typeof record.proposal === 'object'
				? (record.proposal as ChatMessage['proposal'])
				: undefined;
		const fileProposal =
			record.fileProposal && typeof record.fileProposal === 'object'
				? (record.fileProposal as ChatMessage['fileProposal'])
				: undefined;
		if (!content && !proposal && !fileProposal) continue;
		const status =
			record.status === 'error' || record.status === 'stopped' || record.status === 'done'
				? record.status
				: 'done';
		const message: ChatMessage = {
			id: str(record.id) || `ai-msg-restored-${messages.length}`,
			role,
			content,
			status
		};
		if (proposal) message.proposal = proposal;
		if (fileProposal) message.fileProposal = fileProposal;
		if (typeof record.createdAt === 'number') message.createdAt = record.createdAt;
		messages.push(message);
	}
	return messages;
};

const titleOf = (session: Partial<StoredSession>, messages: ChatMessage[]): string => {
	const title = str(session.title).trim();
	if (title) return title.slice(0, 80);
	const firstUser = messages.find((message) => message.role === 'user' && message.content);
	return firstUser ? firstUser.content.trim().slice(0, 16) : '';
};

export const normalizeSession = (value: unknown): StoredSession | null => {
	if (value === null || typeof value !== 'object') return null;
	const record = value as Partial<StoredSession>;
	const id = str(record.id);
	if (!id) return null;
	const messages = normalizeMessages(record.messages);
	const createdAt = num(record.createdAt);
	const updatedAt = num(record.updatedAt) || createdAt;
	return {
		version: SESSION_VERSION,
		id,
		title: titleOf(record, messages),
		project: str(record.project),
		messages,
		createdAt,
		updatedAt
	};
};

export async function loadSessions(options: SessionFileOptions = {}): Promise<StoredSession[]> {
	const dir = rootOf(options);
	let names: string[] = [];
	try {
		names = await fs.promises.readdir(dir);
	} catch {
		return [];
	}
	const sessions = (
		await Promise.all(
			names.map(async (name): Promise<StoredSession | null> => {
				if (!name.toLowerCase().endsWith('.json')) return null;
				const file = path.join(dir, name);
				try {
					const stat = await fs.promises.stat(file);
					if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return null;
					const text = await fs.promises.readFile(file, 'utf8');
					return normalizeSession(JSON.parse(text) as unknown);
				} catch {
					// 单个损坏文件不应影响其他会话加载
					return null;
				}
			})
		)
	).filter((session): session is StoredSession => session !== null);
	return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveSession(
	session: StoredSession,
	options: SessionFileOptions = {}
): Promise<void> {
	const normalized = normalizeSession(session);
	if (!normalized) return;
	const dir = rootOf(options);
	await ensureDir(dir);
	await FSP.writeFile(fileOf(normalized.id, options), JSON.stringify(normalized, null, 2));
}

export async function deleteSession(id: string, options: SessionFileOptions = {}): Promise<void> {
	try {
		await fs.promises.rm(fileOf(id, options), { force: true });
	} catch {
		// 已删除或不可写时保持静默：本地文件不应阻断会话管理
	}
}

export async function renameSession(
	id: string,
	title: string,
	options: SessionFileOptions = {}
): Promise<void> {
	const file = fileOf(id, options);
	try {
		const text = await fs.promises.readFile(file, 'utf8');
		const session = normalizeSession(JSON.parse(text) as unknown);
		if (!session) return;
		session.title = title.trim().slice(0, 80);
		session.updatedAt = Date.now();
		await saveSession(session, options);
	} catch {
		// 文件不存在或损坏时忽略重命名
	}
}
