import { beforeEach, describe, expect, it } from 'vitest';
import { getAssistantStore } from '@app/stores/assistant';

beforeEach(() => {
	getAssistantStore().clear();
});

describe('assistant fresh session', () => {
	it('强制新建会话时保留旧会话消息', () => {
		const store = getAssistantStore();
		store.messages.push({ id: 'u1', role: 'user', content: '旧对话', status: 'done' });
		const before = store.sessions.length;
		store.prepareFreshSession(true);
		expect(store.sessions.length).toBe(before + 1);
		expect(store.messages).toHaveLength(0);
	});

	it('非强制且没有待新建标记时不额外创建会话', () => {
		const store = getAssistantStore();
		const before = store.sessions.length;
		store.prepareFreshSession(false);
		expect(store.sessions.length).toBe(before);
	});
});
