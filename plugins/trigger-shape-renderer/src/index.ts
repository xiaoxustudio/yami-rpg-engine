import { definePlugin, type PluginI18n, type PluginManifest } from '@yami/plugin-sdk';
import pkg from '../package.json';
import { messages } from './i18n';

const manifest = (pkg as { yami?: { plugin?: PluginManifest } }).yami?.plugin;
const contributes = manifest?.contributes ?? {};

interface LocalizedOption {
	label?: string;
	labelKey?: string;
	value: unknown;
}

interface LocalizedParameter {
	key: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	options?: LocalizedOption[];
	[key: string]: unknown;
}

interface LocalizedContribution {
	id: string;
	i18nKey?: string;
	title?: string;
	titleKey?: string;
	description?: string;
	descriptionKey?: string;
	parameters?: LocalizedParameter[];
	[key: string]: unknown;
}

function translate(i18n: PluginI18n, key: string, fallback: unknown): unknown {
	if (!key) return fallback;
	const value = i18n.t(key);
	return value === key ? fallback : value;
}

function localizeContribution<T extends LocalizedContribution>(
	i18n: PluginI18n,
	contribution: T
): T {
	const copy: LocalizedContribution = { ...contribution };
	const namespace = typeof copy.i18nKey === 'string' ? copy.i18nKey : '';
	if (typeof copy.title === 'string') {
		copy.title = translate(
			i18n,
			copy.titleKey || (namespace ? `${namespace}.title` : ''),
			copy.title
		) as string;
	}
	if (typeof copy.description === 'string') {
		copy.description = translate(
			i18n,
			copy.descriptionKey || (namespace ? `${namespace}.description` : ''),
			copy.description
		) as string;
	}
	if (Array.isArray(copy.parameters)) {
		copy.parameters = copy.parameters.map((parameter) => {
			const next: LocalizedParameter = { ...parameter };
			const prefix = namespace ? `${namespace}.parameters.${next.key}` : '';
			if (typeof next.title === 'string') {
				next.title = translate(
					i18n,
					next.titleKey || (prefix ? `${prefix}.title` : ''),
					next.title
				) as string;
			}
			if (typeof next.description === 'string') {
				next.description = translate(
					i18n,
					next.descriptionKey || (prefix ? `${prefix}.description` : ''),
					next.description
				) as string;
			}
			if (Array.isArray(next.options)) {
				next.options = next.options.map((option, index) => ({
					...option,
					label: translate(
						i18n,
						option.labelKey || (prefix ? `${prefix}.options.${index}` : ''),
						option.label
					) as string
				}));
			}
			return next;
		});
	}
	return copy as T;
}

export default definePlugin({
	activate(ctx) {
		for (const [locale, entries] of Object.entries(messages)) {
			ctx.i18n.addMessages(locale, entries);
		}
		for (const contribution of contributes['runtime.plugins'] ?? []) {
			ctx.register('runtime.plugins', localizeContribution(ctx.i18n, contribution));
		}
		for (const contribution of contributes['runtime.commands'] ?? []) {
			ctx.register('runtime.commands', localizeContribution(ctx.i18n, contribution));
		}
		for (const contribution of contributes['runtime.scripts'] ?? []) {
			ctx.register('runtime.scripts', localizeContribution(ctx.i18n, contribution));
		}
	},
	deactivate() {}
});
