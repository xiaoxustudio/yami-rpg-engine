import { describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

const { clipboardWrite } = vi.hoisted(() => ({ clipboardWrite: vi.fn() }));

vi.mock('@app/services/ipc/bridge.ts', () => ({
	YamiIpc: {
		sync: {
			clipboardWrite
		}
	}
}));

import { GlobalClipboard } from '@app/utils/clipboard';

describe('GlobalClipboard.write', () => {
	it('跨 IPC 前把 reactive 数据转成可结构化克隆的纯 JSON', () => {
		const data = reactive([{ id: 'command', params: { eventId: 'e1' } }]);
		GlobalClipboard.write('yami.commands', data);
		const payload = clipboardWrite.mock.calls.at(-1)?.[1];
		expect(() => structuredClone(payload)).not.toThrow();
		expect(payload).toEqual([{ id: 'command', params: { eventId: 'e1' } }]);
	});
});
