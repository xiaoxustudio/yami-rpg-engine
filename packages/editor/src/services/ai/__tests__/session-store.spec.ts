import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	deleteSession,
	loadSessions,
	renameSession,
	saveSession,
	type StoredSession
} from '@app/services/ai/session-store.ts';

let base = '';

const session = (id: string, overrides: Partial<StoredSession> = {}): StoredSession => ({
	version: 1,
	id,
	title: '',
	project: '项目A',
	messages: [
		{ id: 'm1', role: 'user', content: '帮我生成一个事件', status: 'done', createdAt: 1 }
	],
	createdAt: 1,
	updatedAt: 2,
	...overrides
});

beforeEach(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-ai-sessions-'));
	vi.mocked(window.yami!.invoke.writeFile).mockImplementation(
		async (file: string, text: string | Uint8Array) => {
			fs.writeFileSync(file, text);
			return true;
		}
	);
});

afterEach(() => {
	fs.rmSync(base, { recursive: true, force: true });
});

describe('AI 会话本地存储', () => {
	it('保存并读取完整会话，标题从首条提问生成', async () => {
		await saveSession(session('s1'), { base });
		const loaded = await loadSessions({ base });
		expect(loaded).toHaveLength(1);
		expect(loaded[0].title).toBe('帮我生成一个事件');
		expect(loaded[0].messages[0]).toMatchObject({
			role: 'user',
			content: '帮我生成一个事件',
			status: 'done'
		});
	});

	it('重命名后持久化新标题', async () => {
		await saveSession(session('s1'), { base });
		await renameSession('s1', '九宫格事件', { base });
		const loaded = await loadSessions({ base });
		expect(loaded[0].title).toBe('九宫格事件');
	});

	it('删除会话文件', async () => {
		await saveSession(session('s1'), { base });
		await deleteSession('s1', { base });
		expect(await loadSessions({ base })).toEqual([]);
	});

	it('损坏或异常文件不影响其他会话加载', async () => {
		await saveSession(session('s1'), { base });
		const dir = path.join(base, 'ai-sessions');
		fs.writeFileSync(path.join(dir, 'broken.json'), '{ not json', 'utf8');
		fs.writeFileSync(path.join(dir, 'empty.json'), '{}', 'utf8');
		const loaded = await loadSessions({ base });
		expect(loaded.map((item) => item.id)).toEqual(['s1']);
	});

	it('异常消息被过滤，streaming 状态恢复为 done', async () => {
		const raw = {
			...session('s1'),
			messages: [
				{ id: 'bad' },
				{ id: 'm1', role: 'user', content: '你好', status: 'streaming' }
			]
		};
		const dir = path.join(base, 'ai-sessions');
		fs.mkdirSync(dir, { recursive: true });
		fs.writeFileSync(path.join(dir, 's1.json'), JSON.stringify(raw), 'utf8');
		const loaded = await loadSessions({ base });
		expect(loaded[0].messages).toHaveLength(1);
		expect(loaded[0].messages[0].status).toBe('done');
	});
});
