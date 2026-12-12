import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingConfig } from '@app/services/project/setting-config';
import {
	DEFAULT_AI_CONFIG,
	getAiConfig,
	isAiConfigured,
	saveAiConfig
} from '@app/services/ai/config.ts';

const host = SettingConfig as unknown as {
	config: Record<string, unknown>;
	save: () => void;
};

const original = host.config.ai;

afterEach(() => {
	if (original === undefined) delete host.config.ai;
	else host.config.ai = original;
	vi.restoreAllMocks();
});

describe('ai config', () => {
	it('没有存储值时使用默认配置', () => {
		delete host.config.ai;
		expect(getAiConfig()).toEqual(DEFAULT_AI_CONFIG);
	});

	it('存储值覆盖默认配置', () => {
		host.config.ai = { model: 'custom-model', temperature: 0.9 };
		const config = getAiConfig();
		expect(config.model).toBe('custom-model');
		expect(config.temperature).toBe(0.9);
		expect(config.baseUrl).toBe(DEFAULT_AI_CONFIG.baseUrl);
	});

	it('缺少接口地址或密钥视为未配置', () => {
		expect(isAiConfigured({ ...DEFAULT_AI_CONFIG, apiKey: '' })).toBe(false);
		expect(isAiConfigured({ ...DEFAULT_AI_CONFIG, baseUrl: ' ' })).toBe(false);
		expect(isAiConfigured({ ...DEFAULT_AI_CONFIG, apiKey: 'k' })).toBe(true);
	});

	it('保存写回 SettingConfig 并落盘', () => {
		delete host.config.ai;
		const save = vi.spyOn(SettingConfig, 'save').mockImplementation(() => undefined);
		const next = saveAiConfig({ apiKey: 'secret', model: 'm' });
		expect(next.apiKey).toBe('secret');
		expect(host.config.ai).toMatchObject({ apiKey: 'secret', model: 'm' });
		expect(save).toHaveBeenCalledTimes(1);
	});

	it('自定义供应商且地址为空时保持为空', () => {
		host.config.ai = { provider: 'custom', baseUrl: '  ' };
		expect(getAiConfig().baseUrl).toBe('');
	});

	it('资源索引自动构建开关可关闭', () => {
		host.config.ai = { autoResourceIndex: false };
		expect(getAiConfig().autoResourceIndex).toBe(false);
		host.config.ai = {};
		expect(getAiConfig().autoResourceIndex).toBe(true);
	});

	it('数值越界时收敛到合法范围', () => {
		host.config.ai = { temperature: 5, maxTokens: 0, timeoutMs: 10 };
		const config = getAiConfig();
		expect(config.temperature).toBe(2);
		expect(config.maxTokens).toBe(1);
		expect(config.timeoutMs).toBe(1000);
	});

	it('新增字段有默认值', () => {
		delete host.config.ai;
		const config = getAiConfig();
		expect(config.provider).toBe('openai');
		expect(config.stream).toBe(true);
		expect(config.allowEventContext).toBe(true);
		expect(config.timeoutMs).toBe(180000);
		expect(config.reasoningEffort).toBe('off');
		expect(config.systemPromptExtra).toBe('');
	});

	it('思考等级保留合法值，非法值回退 off', () => {
		host.config.ai = { reasoningEffort: 'high' };
		expect(getAiConfig().reasoningEffort).toBe('high');
		host.config.ai = { reasoningEffort: 'ultra' };
		expect(getAiConfig().reasoningEffort).toBe('off');
	});

	it('保存后可读回新增字段', () => {
		delete host.config.ai;
		vi.spyOn(SettingConfig, 'save').mockImplementation(() => undefined);
		saveAiConfig({
			provider: 'custom',
			stream: false,
			allowEventContext: false,
			systemPromptExtra: '保持简洁'
		});
		const config = getAiConfig();
		expect(config.provider).toBe('custom');
		expect(config.stream).toBe(false);
		expect(config.allowEventContext).toBe(false);
		expect(config.systemPromptExtra).toBe('保持简洁');
	});
});
