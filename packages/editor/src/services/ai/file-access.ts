import fs from 'node:fs';
import path from 'node:path';
import { Editor } from '@app/services/project/editor.ts';

export interface FileOp {
	action: 'write' | 'delete';
	path: string;
	content?: string;
}

export interface FileProposal {
	ops: FileOp[];
}

export interface FileQuery {
	files: string[];
}

export interface FileOpResult {
	action: string;
	path: string;
	ok: boolean;
	message?: string;
}

const MAX_OPS = 5;
const MAX_READ_BYTES = 200 * 1024;
const MAX_CONTENT_CHARS = 200000;

export const projectRoot = (): string => {
	const project = Editor.config?.project;
	if (!project) return '';
	return path.dirname(project);
};

export const resolveProjectPath = (relative: string): string | null => {
	const root = projectRoot();
	if (!root) return null;
	const resolved = path.resolve(root, relative);
	const normalizedRoot = path.resolve(root);
	if (resolved !== normalizedRoot && !resolved.startsWith(normalizedRoot + path.sep)) {
		return null;
	}
	return resolved;
};

export function readProjectFile(relative: string): { content?: string; error?: string } {
	const resolved = resolveProjectPath(relative);
	if (!resolved) return { error: '路径不在项目目录内' };
	try {
		const stat = fs.statSync(resolved);
		if (!stat.isFile()) return { error: '不是文件' };
		if (stat.size > MAX_READ_BYTES) return { error: '文件超过读取上限 200KB' };
		return { content: fs.readFileSync(resolved, 'utf8') };
	} catch (error) {
		return { error: (error as Error).message };
	}
}

export function applyFileOps(ops: FileOp[]): FileOpResult[] {
	const results: FileOpResult[] = [];
	for (const op of ops.slice(0, MAX_OPS)) {
		const resolved = resolveProjectPath(op.path);
		if (!resolved) {
			results.push({
				action: op.action,
				path: op.path,
				ok: false,
				message: '路径不在项目目录内'
			});
			continue;
		}
		try {
			if (op.action === 'write') {
				const content = String(op.content ?? '');
				if (content.length > MAX_CONTENT_CHARS) {
					results.push({
						action: op.action,
						path: op.path,
						ok: false,
						message: '内容超过写入上限'
					});
					continue;
				}
				fs.mkdirSync(path.dirname(resolved), { recursive: true });
				fs.writeFileSync(resolved, content, 'utf8');
				results.push({ action: op.action, path: op.path, ok: true });
			} else {
				fs.rmSync(resolved, { force: true });
				results.push({ action: op.action, path: op.path, ok: true });
			}
		} catch (error) {
			results.push({
				action: op.action,
				path: op.path,
				ok: false,
				message: (error as Error).message
			});
		}
	}
	return results;
}

const FILE_BLOCK_RE = /```yami-files\s*([\s\S]*?)```/i;
const QUERY_BLOCK_RE = /```yami-query\s*([\s\S]*?)```/i;

const safeJson = (text: string): unknown => {
	try {
		return JSON.parse(text.trim());
	} catch {
		return null;
	}
};

export function parseFileProposal(text: string): { body: string; proposal: FileProposal | null } {
	const match = FILE_BLOCK_RE.exec(text);
	if (!match) return { body: text.trim(), proposal: null };
	const body = text.replace(match[0], '').trim();
	const json = safeJson(match[1]);
	const rawOps = (json as { ops?: unknown } | null)?.ops;
	if (!Array.isArray(rawOps) || rawOps.length === 0) return { body, proposal: null };
	const ops: FileOp[] = [];
	for (const value of rawOps.slice(0, MAX_OPS)) {
		const raw = value as { action?: unknown; path?: unknown; content?: unknown };
		if (raw?.action !== 'write' && raw?.action !== 'delete') continue;
		if (typeof raw.path !== 'string' || raw.path.trim() === '') continue;
		ops.push({
			action: raw.action,
			path: raw.path,
			content: typeof raw.content === 'string' ? raw.content : undefined
		});
	}
	return { body, proposal: ops.length > 0 ? { ops } : null };
}

export function parseFileQuery(text: string): { body: string; query: FileQuery | null } {
	const match = QUERY_BLOCK_RE.exec(text);
	if (!match) return { body: text.trim(), query: null };
	const body = text.replace(match[0], '').trim();
	const json = safeJson(match[1]);
	const rawFiles = (json as { files?: unknown } | null)?.files;
	if (!Array.isArray(rawFiles)) return { body, query: null };
	const files = rawFiles
		.filter((file): file is string => typeof file === 'string' && file.trim().length > 0)
		.slice(0, MAX_OPS);
	return { body, query: files.length > 0 ? { files } : null };
}
