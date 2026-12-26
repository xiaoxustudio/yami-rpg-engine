import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { yamiPlugin } from '@yami/plugin-cli';

export default defineConfig({
	plugins: [vue(), yamiPlugin()]
});
