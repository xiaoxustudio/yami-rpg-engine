export const SEMVER_VERSION =
	/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

export function parseVersion(
	input: string
): { major: number; minor: number; patch: number; prerelease: string } | null {
	const match = SEMVER_VERSION.exec(input.trim());
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
		prerelease: match[4] ?? ''
	};
}

function comparePrerelease(left: string, right: string): number {
	if (left === right) return 0;
	if (left === '') return 1;
	if (right === '') return -1;
	const leftParts = left.split('.');
	const rightParts = right.split('.');
	const length = Math.max(leftParts.length, rightParts.length);
	for (let index = 0; index < length; index++) {
		const a = leftParts[index];
		const b = rightParts[index];
		if (a === undefined) return -1;
		if (b === undefined) return 1;
		const aNumeric = /^\d+$/.test(a);
		const bNumeric = /^\d+$/.test(b);
		if (aNumeric && bNumeric) {
			const diff = Number(a) - Number(b);
			if (diff !== 0) return diff < 0 ? -1 : 1;
		} else if (aNumeric) {
			return -1;
		} else if (bNumeric) {
			return 1;
		} else if (a !== b) {
			return a < b ? -1 : 1;
		}
	}
	return 0;
}

export function compareVersions(
	left: { major: number; minor: number; patch: number; prerelease: string },
	right: { major: number; minor: number; patch: number; prerelease: string }
): number {
	for (const key of ['major', 'minor', 'patch'] as const) {
		const diff = left[key] - right[key];
		if (diff !== 0) return diff < 0 ? -1 : 1;
	}
	return comparePrerelease(left.prerelease, right.prerelease);
}

interface LooseVersion {
	major: number;
	minor: number | null;
	patch: number | null;
	prerelease: string;
}

function parseLoose(input: string): LooseVersion | null {
	const match =
		/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(input);
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: match[2] === undefined ? null : Number(match[2]),
		patch: match[3] === undefined ? null : Number(match[3]),
		prerelease: match[4] ?? ''
	};
}

function fillVersion(version: LooseVersion): {
	major: number;
	minor: number;
	patch: number;
	prerelease: string;
} {
	return {
		major: version.major,
		minor: version.minor ?? 0,
		patch: version.patch ?? 0,
		prerelease: version.prerelease
	};
}

function upperBound(
	version: LooseVersion,
	operator: '^' | '~'
): { major: number; minor: number; patch: number; prerelease: string } {
	if (operator === '~') {
		if (version.minor === null)
			return { major: version.major + 1, minor: 0, patch: 0, prerelease: '' };
		return { major: version.major, minor: version.minor + 1, patch: 0, prerelease: '' };
	}
	if (version.major > 0) return { major: version.major + 1, minor: 0, patch: 0, prerelease: '' };
	if (version.minor === null) return { major: 1, minor: 0, patch: 0, prerelease: '' };
	if (version.minor > 0) return { major: 0, minor: version.minor + 1, patch: 0, prerelease: '' };
	return { major: 0, minor: 0, patch: (version.patch ?? 0) + 1, prerelease: '' };
}

function matchComparator(
	current: { major: number; minor: number; patch: number; prerelease: string },
	token: string
): boolean {
	if (token === '*' || token === 'x' || token === 'X') return true;
	const match = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(token);
	if (!match) return false;
	const operator = match[1] ?? '=';
	const loose = parseLoose(match[2]);
	if (!loose) return false;
	const base = fillVersion(loose);
	const partial = loose.minor === null || loose.patch === null;
	switch (operator) {
		case '^':
		case '~': {
			if (compareVersions(current, base) < 0) return false;
			return compareVersions(current, upperBound(loose, operator)) < 0;
		}
		case '>=':
			return compareVersions(current, base) >= 0;
		case '>':
			return compareVersions(current, base) > 0;
		case '<=':
			return compareVersions(current, base) <= 0;
		case '<':
			return compareVersions(current, base) < 0;
		default: {
			if (!partial) return compareVersions(current, base) === 0;
			if (compareVersions(current, base) < 0) return false;
			const upper = {
				major: loose.minor === null ? loose.major + 1 : loose.major,
				minor: loose.minor === null ? 0 : loose.minor + 1,
				patch: 0,
				prerelease: ''
			};
			return compareVersions(current, upper) < 0;
		}
	}
}

export function satisfiesVersion(version: string, range: string): boolean {
	const current = parseVersion(version);
	if (!current) return false;
	const alternatives = range
		.split('||')
		.map((part) => part.trim())
		.filter((part) => part.length > 0);
	if (alternatives.length === 0) return false;
	return alternatives.some((alternative) =>
		alternative.split(/\s+/).every((token) => matchComparator(current, token))
	);
}
