export interface SemVer {
	major: number;
	minor: number;
	patch: number;
	prerelease: string[];
	build: string[];
}

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

export function parseSemver(input: unknown): SemVer | null {
	if (typeof input !== 'string') return null;
	const match = SEMVER_RE.exec(input.trim());
	if (!match) return null;
	const [, major, minor, patch, prerelease, build] = match;
	return {
		major: Number(major),
		minor: Number(minor),
		patch: Number(patch),
		prerelease: prerelease ? prerelease.split('.') : [],
		build: build ? build.split('.') : []
	};
}

export function isValidSemver(input: unknown): boolean {
	return parseSemver(input) !== null;
}

const comparePrerelease = (left: string[], right: string[]): number => {
	if (left.length === 0 && right.length === 0) return 0;
	if (left.length === 0) return 1;
	if (right.length === 0) return -1;
	const length = Math.max(left.length, right.length);
	for (let i = 0; i < length; i++) {
		const a = left[i];
		const b = right[i];
		if (a === undefined) return -1;
		if (b === undefined) return 1;
		const aNumeric = /^\d+$/.test(a);
		const bNumeric = /^\d+$/.test(b);
		if (aNumeric && bNumeric) {
			const diff = Number(a) - Number(b);
			if (diff !== 0) return diff > 0 ? 1 : -1;
		} else if (aNumeric) {
			return -1;
		} else if (bNumeric) {
			return 1;
		} else if (a !== b) {
			return a > b ? 1 : -1;
		}
	}
	return 0;
};

export function compareSemver(left: unknown, right: unknown): number {
	const a = parseSemver(left) ?? parseSemver('0.0.0')!;
	const b = parseSemver(right) ?? parseSemver('0.0.0')!;
	if (a.major !== b.major) return a.major > b.major ? 1 : -1;
	if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
	if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
	return comparePrerelease(a.prerelease, b.prerelease);
}
