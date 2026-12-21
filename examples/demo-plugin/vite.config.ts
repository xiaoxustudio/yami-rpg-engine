import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { yamiPlugin } from '../../packages/plugin-cli/src/preset.mjs';

export default defineConfig({
	plugins: [vue(), yamiPlugin()]
});
