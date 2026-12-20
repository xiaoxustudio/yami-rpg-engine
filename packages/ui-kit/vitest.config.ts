import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

export default defineConfig({
	plugins: [vue()],
	resolve: {
		alias: [
			{
				find: /^@ui-kit$/,
				replacement: fileURLToPath(new URL('./src/index.ts', import.meta.url))
			},
			{
				find: /^@ui-kit\/(.*)$/,
				replacement: fileURLToPath(new URL('./src/$1', import.meta.url))
			}
		]
	},
	css: {
		preprocessorOptions: {
			scss: {
				loadPaths: [fileURLToPath(new URL('./src/styles', import.meta.url))]
			}
		}
	},
	test: {
		environment: 'jsdom',
		include: ['src/**/*.spec.ts'],
		// 同 editor：只统计逻辑层，不给组件 SFC 全量插桩（理由见 packages/editor/vitest.config.ts）。
		coverage: {
			provider: 'v8',
			reporter: ['text-summary', 'json-summary'],
			reportsDirectory: 'coverage',
			reportOnFailure: true,
			include: ['src/composables/**/*.ts', 'src/utils/**/*.ts'],
			exclude: ['**/*.spec.ts', '**/__tests__/**', '**/*.d.ts']
		}
	}
});
