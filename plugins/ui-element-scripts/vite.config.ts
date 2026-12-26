import { defineConfig } from 'vite';
import { yamiPlugin } from '@yami/plugin-cli';

export default defineConfig({
	plugins: [yamiPlugin()]
});
