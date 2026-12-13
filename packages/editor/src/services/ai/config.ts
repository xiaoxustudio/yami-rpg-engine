import { SettingConfig } from '@app/services/project/setting-config';
import type { AiConfig } from './types.ts';

export const DEFAULT_AI_CONFIG: AiConfig = {
	provider: 'openai',
	baseUrl: 'https://api.openai.com/v1',
	apiKey: '',
	model: 'gpt-4o-mini',
	temperature: 0.3,
	maxTokens: 1500,
	reasoningEffort: 'off',
	stream: true,
	timeoutMs: 180000,
	allowEventContext: true,
	systemPromptExtra: '',
	autoApply: false,
	autoResourceIndex: true,
	keepFloatingBall: true
};

export const REASONING_EFFORTS = ['off', 'low', 'medium', 'high'] as const;

const normalizeReasoning = (value: unknown): string => {
	const effort = typeof value === 'string' ? value : '';
	return (REASONING_EFFORTS as readonly string[]).includes(effort)
		? effort
		: DEFAULT_AI_CONFIG.reasoningEffort;
};

const configHost = (): { config: Record<string, unknown>; save: () => void } | null => {
	const target = SettingConfig as unknown as
		| { config?: Record<string, unknown>; save?: () => void }
		| undefined;
	if (!target?.config) return null;
	return target as { config: Record<string, unknown>; save: () => void };
};

const numberOr = (value: unknown, fallback: number, min: number, max: number): number => {
	const num = Number(value);
	if (!Number.isFinite(num)) return fallback;
	return Math.min(Math.max(num, min), max);
};

const booleanOr = (value: unknown, fallback: boolean): boolean =>
	typeof value === 'boolean' ? value : fallback;

export function getAiConfig(): AiConfig {
	const stored = configHost()?.config.ai as Partial<AiConfig> | undefined;
	const config = { ...DEFAULT_AI_CONFIG, ...stored };
	const baseUrl = String(config.baseUrl ?? '').trim();
	return {
		provider: String(config.provider ?? DEFAULT_AI_CONFIG.provider),
		baseUrl: baseUrl || (config.provider === 'custom' ? '' : DEFAULT_AI_CONFIG.baseUrl),
		apiKey: String(config.apiKey ?? ''),
		model: String(config.model ?? '').trim(),
		temperature: numberOr(config.temperature, DEFAULT_AI_CONFIG.temperature, 0, 2),
		maxTokens: Math.trunc(numberOr(config.maxTokens, DEFAULT_AI_CONFIG.maxTokens, 1, 100000)),
		reasoningEffort: normalizeReasoning(config.reasoningEffort),
		stream: booleanOr(config.stream, DEFAULT_AI_CONFIG.stream),
		timeoutMs: Math.trunc(
			numberOr(config.timeoutMs, DEFAULT_AI_CONFIG.timeoutMs, 1000, 600000)
		),
		allowEventContext: booleanOr(config.allowEventContext, DEFAULT_AI_CONFIG.allowEventContext),
		systemPromptExtra: String(config.systemPromptExtra ?? ''),
		autoApply: booleanOr(config.autoApply, DEFAULT_AI_CONFIG.autoApply),
		autoResourceIndex: booleanOr(config.autoResourceIndex, DEFAULT_AI_CONFIG.autoResourceIndex),
		keepFloatingBall: booleanOr(config.keepFloatingBall, DEFAULT_AI_CONFIG.keepFloatingBall)
	};
}

export function isAiConfigured(config: AiConfig = getAiConfig()): boolean {
	return Boolean(config.baseUrl.trim() && config.model.trim() && config.apiKey.trim());
}

export function saveAiConfig(patch: Partial<AiConfig>): AiConfig {
	const next = { ...getAiConfig(), ...patch };
	const host = configHost();
	if (host) {
		host.config.ai = next;
		host.save();
	}
	return next;
}
