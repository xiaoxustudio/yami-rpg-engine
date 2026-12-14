import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEditor } from '@app/commands/event-editor.ts';
import type { EventListItem } from '@app/commands/event-editor.ts';
import { Data } from '@app/data/data-object.ts';
import type { AiChatMessage } from '@app/services/ipc/ai-api.ts';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantStore } from '@app/stores/assistant';
import { resetResourceIndex } from '@app/services/ai/resource-index/index.ts';

const startChatMock = vi.hoisted(() => vi.fn());

vi.mock('@app/services/ai/client.ts', () => ({ startChat: startChatMock }));

const GUID = '102f385c0ceec6cc';
const configHost = SettingConfig as unknown as { config: Record<string, unknown> };
const originalAiConfig = configHost.config.ai;
const originalList = EventEditor.list;
const originalCommandList = EventEditor.commandList;
const originalPresets = Data.uiPresets;
const originalUi = Data.ui;
const originalManifest = Data.manifest;

const makeItem = (): EventListItem =>
	({
		id: 'event-1',
		name: 'demo',
		filter: 'local',
		type: 'mouseClick',
		event: { type: 'mouseClick', enabled: true, commands: [] },
		commands: []
	}) as unknown as EventListItem;

beforeEach(() => {
	configHost.config.ai = {
		provider: 'custom',
		baseUrl: 'https://example.test/v1',
		model: 'model',
		apiKey: 'key',
		maxTokens: 100,
		temperature: 0.3,
		reasoningEffort: 'off',
		stream: true,
		timeoutMs: 60000,
		allowEventContext: true,
		systemPromptExtra: '',
		autoApply: false
	};
	EventEditor.list = { read: () => makeItem() } as never;
	EventEditor.commandList = { readRows: () => [] } as never;
	Data.uiPresets = {
		[GUID]: { uiId: 'ui-1', data: { class: 'text', name: '标题' } }
	} as never;
	Data.ui = {
		'ui-1': {
			nodes: [{ name: '标题', presetId: GUID }]
		}
	} as never;
	Data.manifest = {
		guidMap: { 'ui-1': { path: 'Assets/UI/标题画面.ui' } }
	} as never;
	startChatMock.mockReset();
	startChatMock.mockReturnValue({ streamId: 's', abort: vi.fn() });
});

afterEach(() => {
	configHost.config.ai = originalAiConfig;
	EventEditor.list = originalList;
	EventEditor.commandList = originalCommandList;
	Data.uiPresets = originalPresets;
	Data.ui = originalUi;
	Data.manifest = originalManifest;
	resetResourceIndex();
	getAssistantStore().stop();
});

describe('GUID 上下文注入', () => {
	it('发送包含 GUID 的问题时，系统提示带上对象信息与读取写法', () => {
		const store = getAssistantStore();
		store.newSession();
		store.send(`读取 ${GUID} 的文本，设置到当前按钮内容`);

		expect(startChatMock).toHaveBeenCalledTimes(1);
		const messages = startChatMock.mock.calls[0][1] as AiChatMessage[];
		const system = messages.find((message) => message.role === 'system')?.content ?? '';
		expect(system).toContain('## 本次输入直接引用的对象');
		expect(system).toContain(GUID);
		expect(system).toContain('元素类型：text');
		expect(system).toContain('text-content');
		expect(system).toContain('读取内容写法');
		expect(system).toContain('## 元素类型与指令选择');
	});

	it('发送资源问题时，系统提示带入项目资源索引', () => {
		const actorId = '1111111111111111';
		const originalActors = Data.actors;
		const manifest = Data.manifest as unknown as {
			guidMap: Record<string, { path: string }>;
		};
		Data.manifest = {
			actors: [{ path: `Assets/角色/英雄.${actorId}.actor` }],
			guidMap: {
				...manifest.guidMap,
				[actorId]: { path: `Assets/角色/英雄.${actorId}.actor` }
			}
		} as never;
		Data.actors = {
			[actorId]: { speed: 4, skills: [{ id: 's1' }], events: [] }
		} as never;
		resetResourceIndex();

		const store = getAssistantStore();
		store.newSession();
		store.send('角色 英雄 有哪些技能');

		expect(startChatMock).toHaveBeenCalledTimes(1);
		const messages = startChatMock.mock.calls[0][1] as AiChatMessage[];
		const system = messages.find((message) => message.role === 'system')?.content ?? '';
		expect(system).toContain('## 项目资源索引');
		expect(system).toContain('英雄');
		expect(system).toContain(actorId);
		Data.actors = originalActors;
	});

	it('发送时把用户上下文索引带入系统提示', () => {
		const store = getAssistantStore();
		store.newSession();
		store.clearContextFiles();
		store.addContextFiles([
			{
				path: 'Assets/角色/主角.actor',
				id: 'a1',
				kind: 'actor',
				name: '主角',
				summary: '主角属性'
			}
		]);
		store.send('看看这个角色');
		expect(startChatMock).toHaveBeenCalledTimes(1);
		const messages = startChatMock.mock.calls[0][1] as AiChatMessage[];
		const system = messages.find((message) => message.role === 'system')?.content ?? '';
		expect(system).toContain('## 用户上下文索引');
		expect(system).toContain('Assets/角色/主角.actor');
		store.clearContextFiles();
	});
});
