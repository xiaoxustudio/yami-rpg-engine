import { beforeEach, describe, expect, it } from 'vitest';
import { getAssistantStore } from '@app/stores/assistant';

beforeEach(() => {
	getAssistantStore().clearContextFiles();
});

describe('assistant context files', () => {
	it('追加索引并去重', () => {
		const store = getAssistantStore();
		store.addContextFiles([
			{ path: 'Assets/a.actor', id: 'a1', kind: 'actor', name: 'A' },
			{ path: 'Assets/b.scene', id: 'b1', kind: 'scene', name: 'B' }
		]);
		store.addContextFiles([{ path: 'Assets/a.actor', id: 'a1', kind: 'actor', name: 'A' }]);
		expect(store.contextFiles).toHaveLength(2);
	});

	it('可以移除单个索引与清空', () => {
		const store = getAssistantStore();
		store.addContextFiles([
			{ path: 'Assets/a.actor', id: 'a1' },
			{ path: 'Assets/b.scene', id: 'b1' }
		]);
		store.removeContextFile('Assets/a.actor');
		expect(store.contextFiles.map((file) => file.path)).toEqual(['Assets/b.scene']);
		store.clearContextFiles();
		expect(store.contextFiles).toHaveLength(0);
	});
});
