import { getYamiI18n } from '@app/i18n';
import type { SettingSection } from './types.ts';

const t = (key: string): string => getYamiI18n().global.t(key);

export const settingSchema: SettingSection[] = [
	{
		id: 'server',
		options: [
			{
				key: 'port',
				type: 'number',
				default: 5959,
				min: 0,
				max: 65535,
				validate: (v) => {
					const n = Number(v);
					return Number.isInteger(n) && n >= 0 && n <= 65535 ? null : '0-65535';
				}
			},
			{ key: 'auto', type: 'checkbox', default: false }
		]
	},
	{
		id: 'apkbuild',
		options: [
			{ key: 'apkPath', type: 'text', default: '@/app-release.apk', hidden: true },
			{ key: 'outputDir', type: 'text', default: '$/decompiled', tooltipPath: true },
			{ key: 'newApkPath', type: 'text', default: '$/app-release-re.apk' },
			{ key: 'apktoolPath', type: 'text', default: '@/apktool.jar', tooltipPath: true }
		]
	},
	{
		id: 'signed',
		options: [
			{ key: 'isSign', type: 'checkbox', default: true, hidden: true },
			{ key: 'jksPath', type: 'text', default: '@/release.jks', tooltipPath: true },
			{ key: 'keyStorePassword', type: 'text', default: '123456' },
			{ key: 'keyAlias', type: 'text', default: 'xuran' },
			{ key: 'keyPassword', type: 'text', default: '123456' },
			{ key: 'apksignerPath', type: 'text', default: '@/apksigner.bat', tooltipPath: true },
			{ key: 'zipalignPath', type: 'text', default: '@/zipalign.exe', tooltipPath: true },
			{
				key: 'signedApkPath',
				type: 'text',
				default: '$/app-debug-signed.apk',
				tooltipPath: true
			}
		]
	},
	{
		id: 'other',
		options: [
			{ key: 'copyAsTextKeepEmptyLine', type: 'checkbox', default: true },
			{
				key: 'browserSearchHistoryLimit',
				type: 'select',
				default: 9,
				optionsFn: () =>
					Array.from({ length: 9 }, (_, i) => ({ name: String(i + 1), value: i + 1 })),
				validate: (v) => {
					const n = Number(v);
					return Number.isInteger(n) && n >= 1 && n <= 9 ? null : '1-9';
				}
			},
			{ key: 'rejectIncompatibleResource', type: 'checkbox', default: false }
		]
	},
	{
		id: 'recent',
		titleKey: 'setting-title-recent',
		titleFallback: 'Recent Projects',
		options: [
			{
				key: 'statsMode',
				type: 'select',
				default: 'count',
				labelKey: 'setting-recent-statsMode-label',
				labelId: 'setting-recent-statsMode-label',
				labelFallback: 'Stats Mode',
				optionsFn: ({ get }) => [
					{ name: get('recent-statsMode-count') || 'Count (只统计数量)', value: 'count' },
					{ name: get('recent-statsMode-size') || 'Size (计算大小)', value: 'size' }
				]
			}
		]
	},
	{
		id: 'github',
		options: [
			{
				key: 'accelerationNode',
				type: 'select',
				default: 'auto',
				optionsFn: async ({ get }) => {
					const { Resources } = await import('@app/module/resource.ts');
					const items = [
						{ name: get('github-acceleration-auto') || '自动选择', value: 'auto' }
					];
					if (typeof Resources !== 'undefined' && Resources._fastGithubArray) {
						Resources._fastGithubArray = await Resources.updateFastGithubArray();
						Resources._fastGithubArray.forEach((url: string, i: number) => {
							const n = i + 1;
							const domain = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
							const nodeLabel = get('github-acceleration-node') || '节点';
							items.push({
								name: `${nodeLabel} ${n} (${domain})`,
								value: `node${n}`
							});
						});
					}
					items.push({
						name: get('github-acceleration-none') || '不使用加速',
						value: 'none'
					});
					return items;
				}
			}
		]
	},
	{
		id: 'startup',
		titleKey: 'setting-title-startup',
		titleFallback: 'Startup',
		options: [
			{
				key: 'loadTiming',
				type: 'select',
				default: 'after-project',
				labelKey: 'setting-startup-loadTiming-label',
				labelId: 'setting-startup-loadTiming-label',
				labelFallback: 'Load core components',
				optionsFn: ({ get }) => [
					{
						name: get('startup-loadTiming-after-project') || 'After opening a project',
						value: 'after-project'
					},
					{
						name: get('startup-loadTiming-after-editor') || 'After opening the editor',
						value: 'after-editor'
					}
				]
			}
		]
	},
	{
		id: 'update',
		titleKey: 'setting-title-update',
		titleFallback: 'Update',
		options: [
			{
				key: 'checkOnStart',
				type: 'checkbox',
				default: true,
				labelKey: 'setting-update-checkOnStart-label',
				labelId: 'setting-update-checkOnStart-label',
				labelFallback: 'Check for updates on startup'
			}
		]
	},
	{
		id: 'ai',
		options: [
			{
				key: 'provider',
				type: 'select',
				default: 'openai',
				optionsFn: () => [
					{
						name: t('components.setting-ai-provider-openai.name'),
						value: 'openai'
					},
					{
						name: t('components.setting-ai-provider-custom.name'),
						value: 'custom'
					}
				]
			},
			{ key: 'baseUrl', type: 'text', default: 'https://api.openai.com/v1' },
			{ key: 'model', type: 'text', default: 'gpt-4o-mini' },
			{ key: 'apiKey', type: 'text', default: '' },
			{
				key: 'maxTokens',
				type: 'number',
				default: 1500,
				min: 1,
				max: 100000,
				validate: (v) => {
					const n = Number(v);
					return Number.isInteger(n) && n >= 1 && n <= 100000 ? null : '1-100000';
				}
			},
			{
				key: 'temperature',
				type: 'number',
				default: 0.3,
				min: 0,
				max: 2,
				step: 0.1,
				decimals: 2,
				validate: (v) => {
					const n = Number(v);
					return Number.isFinite(n) && n >= 0 && n <= 2 ? null : '0-2';
				}
			},
			{
				key: 'reasoningEffort',
				type: 'select',
				default: 'off',
				optionsFn: () => [
					{
						name: t('components.setting-ai-reasoning-effort-off.name'),
						value: 'off'
					},
					{
						name: t('components.setting-ai-reasoning-effort-low.name'),
						value: 'low'
					},
					{
						name: t('components.setting-ai-reasoning-effort-medium.name'),
						value: 'medium'
					},
					{
						name: t('components.setting-ai-reasoning-effort-high.name'),
						value: 'high'
					}
				]
			},
			{
				key: 'timeoutMs',
				type: 'number',
				default: 180000,
				min: 1000,
				max: 600000,
				step: 1000,
				validate: (v) => {
					const n = Number(v);
					return Number.isInteger(n) && n >= 1000 && n <= 600000 ? null : '1000-600000';
				}
			},
			{ key: 'stream', type: 'checkbox', default: true },
			{ key: 'allowEventContext', type: 'checkbox', default: true },
			{ key: 'systemPromptExtra', type: 'text', default: '' },
			{ key: 'autoApply', type: 'checkbox', default: false },
			{ key: 'autoResourceIndex', type: 'checkbox', default: true },
			{ key: 'keepFloatingBall', type: 'checkbox', default: true }
		]
	}
];

export function buildDefaultConfig(
	schema: SettingSection[] = settingSchema
): Record<string, unknown> {
	const cfg: Record<string, unknown> = {};
	const build = (sections: SettingSection[], target: Record<string, unknown>) => {
		for (const s of sections) {
			const section = (target[s.id] = {}) as Record<string, unknown>;
			for (const o of s.options) section[o.key] = o.default;
			if (s.subgroups) build(s.subgroups, section);
		}
	};
	build(schema, cfg);
	return cfg;
}
