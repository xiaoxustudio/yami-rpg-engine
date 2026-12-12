import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	applyFileOps,
	parseFileProposal,
	parseFileQuery,
	readProjectFile,
	resolveProjectPath
} from '@app/services/ai/file-access.ts';
import { Editor } from '@app/services/project/editor.ts';

const originalConfig = Editor.config;
let root = '';

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), 'yami-ai-files-'));
	Editor.config = { project: path.join(root, 'game.yamirpg') } as never;
});

afterEach(() => {
	Editor.config = originalConfig;
	fs.rmSync(root, { recursive: true, force: true });
});

describe('文件访问', () => {
	it('限制在项目目录内', () => {
		expect(resolveProjectPath('../outside.json')).toBeNull();
		expect(resolveProjectPath('Data/a.json')).toContain('Data');
	});

	it('写入、读取、删除文件', () => {
		const result = applyFileOps([
			{ action: 'write', path: 'Data/test.json', content: '{"a":1}' }
		]);
		expect(result[0].ok).toBe(true);
		expect(readProjectFile('Data/test.json').content).toBe('{"a":1}');
		expect(fs.existsSync(path.join(root, 'Data/test.json'))).toBe(true);

		const deleted = applyFileOps([{ action: 'delete', path: 'Data/test.json' }]);
		expect(deleted[0].ok).toBe(true);
		expect(fs.existsSync(path.join(root, 'Data/test.json'))).toBe(false);
	});

	it('拒绝项目目录外的写入', () => {
		const result = applyFileOps([{ action: 'write', path: '../outside.json', content: 'x' }]);
		expect(result[0].ok).toBe(false);
		expect(result[0].message).toContain('项目目录');
	});

	it('解析 yami-files 提案并剥离代码块', () => {
		const parsed = parseFileProposal(
			'说明\n```yami-files\n{"ops":[{"action":"write","path":"Data/a.json","content":"{}"}]}\n```'
		);
		expect(parsed.body).toBe('说明');
		expect(parsed.proposal?.ops[0]).toMatchObject({
			action: 'write',
			path: 'Data/a.json',
			content: '{}'
		});
	});

	it('解析 yami-query 读取请求', () => {
		const parsed = parseFileQuery('```yami-query\n{"files":["Data/a.json"]}\n```');
		expect(parsed.query?.files).toEqual(['Data/a.json']);
		expect(parsed.body).toBe('');
	});
});
