import { defineConfig } from '__VITE_IMPORT__';
import vue from '__PLUGIN_VUE_IMPORT__';
import { yamiPlugin } from '__PLUGIN_CLI_IMPORT__';

export default defineConfig({
	plugins: [vue(), yamiPlugin()]
});
