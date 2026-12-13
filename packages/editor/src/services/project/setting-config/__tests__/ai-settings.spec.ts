import { describe, expect, it } from 'vitest';
import { buildDefaultConfig, settingSchema } from '../schema.ts';

const section = settingSchema.find((item) => item.id === 'ai');

describe('AI 设置分区', () => {
	it('包含全部可配置项', () => {
		expect(section).toBeDefined();
		expect(section!.options.map((option) => option.key)).toEqual([
			'provider',
			'baseUrl',
			'model',
			'apiKey',
			'maxTokens',
			'temperature',
			'reasoningEffort',
			'timeoutMs',
			'stream',
			'allowEventContext',
			'systemPromptExtra',
			'autoApply',
			'autoResourceIndex',
			'keepFloatingBall'
		]);
	});

	it('默认值写入默认配置', () => {
		const ai = (buildDefaultConfig() as { ai: Record<string, unknown> }).ai;
		expect(ai).toMatchObject({
			provider: 'openai',
			baseUrl: 'https://api.openai.com/v1',
			model: 'gpt-4o-mini',
			apiKey: '',
			maxTokens: 1500,
			temperature: 0.3,
			reasoningEffort: 'off',
			timeoutMs: 180000,
			stream: true,
			allowEventContext: true,
			systemPromptExtra: '',
			autoApply: false,
			autoResourceIndex: true,
			keepFloatingBall: true
		});
	});

	it('数值项校验越界值', () => {
		const byKey = (key: string) => section!.options.find((option) => option.key === key)!;
		expect(byKey('temperature').validate!(2.5, {})).not.toBeNull();
		expect(byKey('temperature').validate!(0.5, {})).toBeNull();
		expect(byKey('maxTokens').validate!(0, {})).not.toBeNull();
		expect(byKey('maxTokens').validate!(2000, {})).toBeNull();
		expect(byKey('timeoutMs').validate!(10, {})).not.toBeNull();
		expect(byKey('timeoutMs').validate!(60000, {})).toBeNull();
	});

	it('供应商选项提供 openai 与 custom', async () => {
		const provider = section!.options.find((option) => option.key === 'provider')!;
		const items = await provider.optionsFn!({ get: (key) => key, config: {} });
		expect(items.map((item) => item.value)).toEqual(['openai', 'custom']);
		expect(items.every((item) => typeof item.name === 'string')).toBe(true);
	});

	it('思考等级选项为 off/low/medium/high', async () => {
		const effort = section!.options.find((option) => option.key === 'reasoningEffort')!;
		const items = await effort.optionsFn!({ get: (key) => key, config: {} });
		expect(items.map((item) => item.value)).toEqual(['off', 'low', 'medium', 'high']);
	});
});
