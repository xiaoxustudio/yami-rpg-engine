import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Window } from '@app/tools/window-object.ts';
import { getAssistantStore } from '@app/stores/assistant';
import { getEditorStore } from '@app/stores/editor';
import type { ChatMessage } from '@app/services/ai/types.ts';
import type { ProjectActionExecutionResult } from '@app/services/ai/project-actions/types.ts';

const executeMock = vi.hoisted(() => vi.fn());

vi.mock('@app/services/ai/project-actions/execute.ts', () => ({
	executeProjectActions: executeMock
}));

const originalIsWindowOpen = Window.isWindowOpen;

const makeMessage = (): ChatMessage => ({
	id: 'msg-wait',
	role: 'assistant',
	content: '',
	status: 'done',
	projectProposal: {
		ops: [{ op: 'attribute.delete', id: 'attr-1' }]
	}
});

const waitingResult: ProjectActionExecutionResult = {
	status: 'waiting',
	results: [],
	wait: {
		kind: 'close-attribute',
		opIndex: 0,
		id: 'attribute',
		name: '对象属性窗口',
		reason: '对象属性窗口正在打开'
	}
};

const doneResult: ProjectActionExecutionResult = {
	status: 'done',
	results: [{ op: 'attribute.delete', target: 'attribute attr-1', ok: true }]
};

beforeEach(() => {
	getEditorStore().setState('open');
	Window.isWindowOpen = () => true;
	executeMock.mockReset();
	const store = getAssistantStore();
	store.newSession();
});

afterEach(() => {
	Window.isWindowOpen = originalIsWindowOpen;
});

describe('assistant project wait', () => {
	it('执行遇到阻塞时进入等待决定状态', async () => {
		executeMock.mockResolvedValue(waitingResult);
		const store = getAssistantStore();
		const message = makeMessage();
		store.messages.push(message);
		await store.executeProject(message);
		expect(message.projectWait?.kind).toBe('close-attribute');
		expect(message.projectWaitState).toBe('decision');
		expect(message.projectExecuted).toBe(false);
	});

	it('拒绝后停止后续操作', async () => {
		executeMock.mockResolvedValue(waitingResult);
		const store = getAssistantStore();
		const message = makeMessage();
		store.messages.push(message);
		await store.executeProject(message);
		store.declineProjectWait(message);
		expect(message.projectExecuted).toBe(true);
		expect(message.projectWait).toBeUndefined();
		expect(message.projectResults?.at(-1)?.message).toContain('拒绝');
	});

	it('同意并解除条件后从阻塞位置继续', async () => {
		executeMock.mockResolvedValueOnce(waitingResult).mockResolvedValueOnce(doneResult);
		const store = getAssistantStore();
		const message = makeMessage();
		store.messages.push(message);
		await store.executeProject(message);
		Window.isWindowOpen = () => false;
		await store.acceptProjectWait(message);
		expect(message.projectWait).toBeUndefined();
		expect(message.projectExecuted).toBe(true);
		expect(executeMock).toHaveBeenLastCalledWith(
			message.projectProposal,
			expect.objectContaining({
				startIndex: 0,
				results: []
			})
		);
		expect(message.projectResults?.at(-1)?.ok).toBe(true);
	});

	it('等待中可以取消，后续操作不执行', async () => {
		executeMock.mockResolvedValue(waitingResult);
		const store = getAssistantStore();
		const message = makeMessage();
		store.messages.push(message);
		await store.executeProject(message);
		const accepting = store.acceptProjectWait(message);
		await new Promise((resolve) => setTimeout(resolve, 20));
		store.cancelProjectWait(message);
		await accepting;
		expect(message.projectExecuted).toBe(true);
		expect(message.projectWait).toBeUndefined();
		expect(message.projectResults?.at(-1)?.message).toContain('取消');
	});
});
