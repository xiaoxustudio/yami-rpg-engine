import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { SettingConfig } from '@app/services/project/setting-config';
import { getAssistantUiStore } from '@app/stores/assistant-ui';
import { getEditorStore } from '@app/stores/editor';

const configHost = SettingConfig as unknown as { config: Record<string, unknown> };
const originalAiConfig = configHost.config.ai;

beforeEach(() => {
	getEditorStore().setState('open');
	delete configHost.config.ai;
	getAssistantUiStore().resetForProject(true);
});

afterAll(() => {
	if (originalAiConfig === undefined) delete configHost.config.ai;
	else configHost.config.ai = originalAiConfig;
	getEditorStore().setState('closed');
});

describe('assistant ui store', () => {
	it('项目未打开时不响应打开请求', () => {
		getEditorStore().setState('closed');
		const ui = getAssistantUiStore();
		ui.openPanel();
		expect(ui.open).toBe(false);
	});

	it('打开、切换与关闭面板', () => {
		const ui = getAssistantUiStore();
		ui.openPanel();
		expect(ui.open).toBe(true);
		ui.togglePanel();
		expect(ui.open).toBe(false);
		ui.togglePanel();
		expect(ui.open).toBe(true);
	});

	it('关闭面板时读取保留悬浮球设置', () => {
		configHost.config.ai = { keepFloatingBall: false };
		const ui = getAssistantUiStore();
		ui.openPanel();
		expect(ui.keepBall).toBe(false);
		ui.closePanel();
		expect(ui.keepBall).toBe(false);
	});

	it('项目关闭时重置面板并隐藏球', () => {
		const ui = getAssistantUiStore();
		ui.openPanel();
		ui.resetForProject(false);
		expect(ui.open).toBe(false);
		ui.resetForProject(true);
		expect(ui.keepBall).toBe(true);
	});
});
