import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllRollbackJournals } from '@app/services/ai/rollback.ts';
import { getAssistantStore } from '@app/stores/assistant';

beforeEach(() => {
	clearAllRollbackJournals();
	getAssistantStore().clear();
});

const seed = (): ReturnType<typeof getAssistantStore> => {
	const store = getAssistantStore();
	store.messages.push(
		{ id: 'u1', role: 'user', content: '第一轮', status: 'done' },
		{ id: 'a1', role: 'assistant', content: '回答一', status: 'done' },
		{ id: 'u2', role: 'user', content: '第二轮', status: 'done' },
		{ id: 'a2', role: 'assistant', content: '回答二', status: 'done' }
	);
	return store;
};

describe('assistant rollback', () => {
	it('从选中的用户轮次回退，并返回后续轮次数', async () => {
		const store = seed();
		const first = store.messages[0];
		const info = store.rollbackInfo(first);
		expect(info.turns).toBe(2);
		expect(info.hasChanges).toBe(false);

		const result = await store.rollbackFrom(first, false);
		expect(result.removed).toBe(4);
		expect(store.messages).toHaveLength(0);
	});

	it('从第二轮回退只移除第二轮', async () => {
		const store = seed();
		const second = store.messages[2];
		expect(store.rollbackInfo(second).turns).toBe(1);
		const result = await store.rollbackFrom(second, false);
		expect(result.removed).toBe(2);
		expect(store.messages.map((message) => message.id)).toEqual(['u1', 'a1']);
	});

	it('回退并撤销更改时返回回退结果', async () => {
		const store = seed();
		const result = await store.rollbackFrom(store.messages[2], true);
		expect(result.outcome).not.toBeNull();
		expect(result.outcome?.reverted).toBe(0);
		expect(store.messages).toHaveLength(2);
	});
});
