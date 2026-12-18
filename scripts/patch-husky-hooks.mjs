import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = '.husky/_';

for (const name of readdirSync(dir)) {
	if (name === '.gitignore' || name === 'h' || name === 'husky.sh') continue;
	const file = join(dir, name);
	const source = readFileSync(file, 'utf8');
	if (!source.startsWith('#!/usr/bin/env sh\n')) continue;
	writeFileSync(file, `#!/bin/sh\n${source.slice('#!/usr/bin/env sh\n'.length)}`);
}
