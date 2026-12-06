import { describe, expect, it } from 'vitest';
import { compareSemver, isValidSemver, parseSemver } from '../semver';

describe('semver', () => {
	it('parses release, prerelease and build metadata', () => {
		expect(parseSemver('v1.2.3')).toMatchObject({
			major: 1,
			minor: 2,
			patch: 3,
			prerelease: [],
			build: []
		});
		expect(parseSemver('1.2.3-beta.2+build.7')).toMatchObject({
			prerelease: ['beta', '2'],
			build: ['build', '7']
		});
		expect(isValidSemver('1.2')).toBe(false);
	});

	it('compares versions with SemVer precedence', () => {
		expect(compareSemver('1.0.10', '1.0.9')).toBe(1);
		expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
		expect(compareSemver('1.0.0', '1.0.0-beta.1')).toBe(1);
		expect(compareSemver('1.0.0-beta.2', '1.0.0-beta.10')).toBe(-1);
		expect(compareSemver('1.0.0-beta.1', '1.0.0-alpha.1')).toBe(1);
	});

	it('treats invalid versions as 0.0.0', () => {
		expect(compareSemver('', '0.0.0')).toBe(0);
		expect(compareSemver('1.0.0', '')).toBe(1);
	});
});
