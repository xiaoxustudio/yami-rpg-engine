import type { Plugin } from 'vite';

export const SHARED_IMPORT_MAP: Record<string, string> = {
	'@open-yami-shared/vue': './assets/shared/vue.js',
	'@open-yami-shared/pinia': './assets/shared/pinia.js',
	'@open-yami-shared/vue-i18n': './assets/shared/vue-i18n.js',
	'@open-yami-shared/plugin-sdk': './assets/shared/plugin-sdk.js',
	'@open-yami-shared/plugin-sdk-vue': './assets/shared/plugin-sdk-vue.js',
	'@open-yami-shared/plugin-host': './assets/shared/plugin-host.js',
	'@open-yami-shared/ui-kit': './assets/shared/ui-kit.js'
};

export function yamiSharedImportMap(): Plugin {
	return {
		name: 'yami-shared-importmap',
		apply: 'build',
		transformIndexHtml() {
			return [
				{
					tag: 'script',
					attrs: { type: 'importmap' },
					children: JSON.stringify({ imports: SHARED_IMPORT_MAP }),
					injectTo: 'head'
				}
			];
		}
	};
}
