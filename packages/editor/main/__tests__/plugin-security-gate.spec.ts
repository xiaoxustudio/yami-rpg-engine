import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const editorRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pluginsDir = path.join(editorRoot, 'src', 'plugins');

function collectSourceFiles(dir: string): string[] {
	const files: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === '__tests__') continue;
		const absolute = path.join(dir, entry.name);
		if (entry.isDirectory()) files.push(...collectSourceFiles(absolute));
		else if (/\.(?:ts|vue)$/.test(entry.name)) files.push(absolute);
	}
	return files;
}

describe('plugin platform Node isolation gate', () => {
	it('keeps plugin platform sources free of direct Node/Electron access', () => {
		const violations: string[] = [];
		for (const file of collectSourceFiles(pluginsDir)) {
			const code = fs.readFileSync(file, 'utf8');
			const patterns: Array<[string, RegExp]> = [
				['__nodeRequire', /__nodeRequire\b/],
				['node: import', /\b(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"]node:/],
				[
					'bare node module',
					/\bfrom\s*['"](?:fs|path|os|child_process|electron|fs-extra|yauzl)['"]/
				],
				['electron import', /\bfrom\s*['"]electron['"]/]
			];
			for (const [label, pattern] of patterns) {
				if (pattern.test(code)) {
					violations.push(`${path.relative(editorRoot, file)}: ${label}`);
				}
			}
		}
		expect(violations).toEqual([]);
	});
});
