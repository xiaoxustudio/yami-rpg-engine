import { defineConfig } from '../../packages/editor/node_modules/vite/dist/node/index.js';
import vue from '../../packages/editor/node_modules/@vitejs/plugin-vue/dist/index.mjs';
import { yamiPlugin } from '../../packages/plugin-cli/dist/preset.js';

export default defineConfig({
	plugins: [vue(), yamiPlugin()]
});
