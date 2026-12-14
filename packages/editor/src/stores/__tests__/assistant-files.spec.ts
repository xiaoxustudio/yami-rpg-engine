import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ChatMessage } from '@app/services/ai/types.ts';
import { Editor } from '@app/services/project/editor.ts';
import { getAssistantStore } from '@app/stores/assistant';

const originalConfig = Editor.config;
let root = '';

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-ai-apply-'));
	Editor.config = { project: path.join(root, 'game.yamirpg') } as never;
});

afterEach(() => {
	Editor.config = originalConfig;
	fs.rmSync(root, { recursive: true, force: true });
});

const message = (proposal: NonNullable<ChatMessage['fileProposal']>): ChatMessage => ({
	id: 'm1',
	role: 'assistant',
	content: '',
	status: 'done',
	fileProposal: proposal
});

describe('applyFiles', () => {
	it('应用写入操作并清除提案', () => {
		const store = getAssistantStore();
		const target = message({
			ops: [{ action: 'write', path: 'Data/a.json', content: '{"a":1}' }]
		});
		const result = store.applyFiles(target);
		expect(result.ok).toBe(true);
		expect(fs.readFileSync(path.join(root, 'Data/a.json'), 'utf8')).toBe('{"a":1}');
		expect(target.fileProposal).toBeUndefined();
	});

	it('拒绝项目目录外的路径', () => {
		const store = getAssistantStore();
		const target = message({
			ops: [{ action: 'write', path: '../outside.json', content: 'x' }]
		});
		const result = store.applyFiles(target);
		expect(result.ok).toBe(false);
		expect(store.errorMessage).toContain('项目目录');
	});
});
