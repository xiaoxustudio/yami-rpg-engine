import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'url';

export default defineConfig({
	base: './',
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
	build: {
		lib: {
			entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
			name: 'YamiUiKit',
			fileName: 'ui-kit'
		},
		rollupOptions: {
			external: ['vue'],
			output: {
				globals: { vue: 'Vue' },
				assetFileNames: (assetInfo) => {
					const name = assetInfo.names?.[0] ?? assetInfo.name ?? '';
					return name.endsWith('.css') ? '[name][extname]' : '[name]-[hash][extname]';
				}
			}
		}
	}
});
