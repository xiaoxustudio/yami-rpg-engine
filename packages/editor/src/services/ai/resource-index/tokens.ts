const STOP_WORDS = new Set([
	'的',
	'了',
	'和',
	'与',
	'在',
	'是',
	'有',
	'个',
	'把',
	'被',
	'对',
	'将',
	'请',
	'帮',
	'我',
	'你',
	'它',
	'the',
	'a',
	'an',
	'of',
	'to',
	'in',
	'on',
	'for',
	'and',
	'or',
	'is',
	'are',
	'with'
]);

const CJK = /[\u3400-\u9fff]/;

export function normalizeText(text: string): string {
	return text.normalize('NFKC').toLowerCase();
}

export function tokenize(text: string): string[] {
	const normalized = normalizeText(text);
	const tokens = new Set<string>();
	for (const part of normalized.split(/[^\p{L}\p{N}]+/u)) {
		if (!part || STOP_WORDS.has(part)) continue;
		if (CJK.test(part)) {
			if (part.length >= 2) tokens.add(part);
			for (let index = 0; index < part.length - 1; index++) {
				tokens.add(part.slice(index, index + 2));
			}
			continue;
		}
		if (part.length >= 2) tokens.add(part);
	}
	return [...tokens];
}

export function addTokens(target: Set<string>, values: Array<string | undefined>): void {
	for (const value of values) {
		if (!value) continue;
		for (const token of tokenize(value)) target.add(token);
	}
}
