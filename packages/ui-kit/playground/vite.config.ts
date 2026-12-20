import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';

const __dirname = import.meta.dirname;

export default defineConfig({
	root: resolve(__dirname, '.'),
	plugins: [vue()],
	resolve: {
		alias: [
			{ find: /^@ui-kit$/, replacement: resolve(__dirname, '../src/index.ts') },
			{ find: /^@ui-kit\/(.*)$/, replacement: resolve(__dirname, '../src/$1') }
		]
	},
	css: {
		preprocessorOptions: {
			scss: {
				loadPaths: [resolve(__dirname, '../src/styles'), resolve(__dirname, 'src')]
			}
		}
	},
	server: {
		host: 'localhost',
		port: 5199,
		strictPort: true
	}
});
