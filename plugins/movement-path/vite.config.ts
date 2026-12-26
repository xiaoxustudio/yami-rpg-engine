import { defineConfig } from 'vite';
import { yamiPlugin } from '@open-yami/plugin-cli';

export default defineConfig({
	plugins: [yamiPlugin()]
});
