import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: ['src/cli.ts', 'src/create.ts', 'src/package.ts', 'src/preset.ts'],
	format: ['esm'],
	platform: 'node',
	target: 'node22',
	outDir: 'dist',
	fixedExtension: false,
	clean: true,
	dts: true,
	sourcemap: true
});
