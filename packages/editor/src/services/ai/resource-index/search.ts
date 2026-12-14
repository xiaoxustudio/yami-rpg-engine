import { normalizeText, tokenize } from './tokens.ts';
import type { ResourceKind, ResourceRecord, ResourceSearchHit } from './types.ts';

const KIND_HINTS: Array<[RegExp, ResourceKind]> = [
	[/自动图块|autotile/i, 'autotile'],
	[/角色|actor|npc/i, 'actor'],
	[/场景对象|scene object/i, 'scene-object'],
	[/场景|scene/i, 'scene'],
	[/图块|tile/i, 'tileset'],
	[/变量|variable/i, 'variable'],
	[/队伍|team/i, 'team'],
	[/物品|item/i, 'item'],
	[/技能|skill/i, 'skill'],
	[/状态|state/i, 'state'],
	[/装备|equipment/i, 'equipment'],
	[/触发器|trigger/i, 'trigger'],
	[/事件|event/i, 'event'],
	[/脚本|script/i, 'script'],
	[/UI|界面/i, 'ui'],
	[/动画|animation/i, 'animation'],
	[/粒子|particle/i, 'particle'],
	[/属性|attribute/i, 'attribute'],
	[/枚举|enum/i, 'enumeration'],
	[/项目|project/i, 'project']
];

const INTENT_PATTERN =
	/角色|场景|图块|自动图块|变量|队伍|物品|技能|状态|装备|触发器|事件|脚本|UI|界面|动画|粒子|属性|枚举|索引|查找|列出|有哪些|哪个|哪里|属于|引用|actor|scene|tile|autotile|variable|team|item|skill|equipment|trigger|script|ui|animation|particle|attribute|enum/i;

export function inferKinds(text: string): ResourceKind[] {
	const kinds: ResourceKind[] = [];
	for (const [pattern, kind] of KIND_HINTS) {
		if (pattern.test(text) && !kinds.includes(kind)) kinds.push(kind);
	}
	return kinds;
}

export function hasResourceIntent(text: string): boolean {
	return INTENT_PATTERN.test(text);
}

const scoreRecord = (
	record: ResourceRecord,
	query: string,
	queryTokens: string[],
	kinds: ResourceKind[]
): { score: number; matched: string[] } => {
	const normalizedQuery = normalizeText(query.trim());
	const normalizedName = normalizeText(record.name);
	const normalizedId = normalizeText(record.id);
	const normalizedPath = normalizeText(record.path);
	const matched: string[] = [];
	let score = 0;
	if (normalizedQuery === normalizedId) {
		score += 100;
		matched.push('id');
	} else if (normalizedQuery === normalizedName) {
		score += 95;
		matched.push('name');
	} else if (
		normalizedName.includes(normalizedQuery) ||
		normalizedQuery.includes(normalizedName)
	) {
		score += 70;
		matched.push('name');
	}
	if (normalizedId.includes(normalizedQuery) && normalizedQuery.length >= 6) {
		score += 50;
		matched.push('id');
	}
	if (normalizedPath.includes(normalizedQuery) && normalizedQuery.length >= 2) {
		score += 40;
		matched.push('path');
	}
	let tokenHits = 0;
	for (const token of queryTokens) {
		if (record.tokens.includes(token)) tokenHits += 1;
	}
	if (tokenHits > 0) {
		score += Math.min(tokenHits * 14, 70);
		matched.push('token');
	}
	if (kinds.length === 0 || kinds.includes(record.kind)) {
		if (kinds.length > 0) score += 12;
	}
	return { score, matched };
};

export function searchRecords(
	records: ResourceRecord[],
	query: string,
	limit = 6
): ResourceSearchHit[] {
	const text = query.trim();
	if (!text) return [];
	const kinds = inferKinds(text);
	const queryTokens = tokenize(text);
	const hits: ResourceSearchHit[] = [];
	for (const record of records) {
		const result = scoreRecord(record, text, queryTokens, kinds);
		if (result.score > 0) hits.push({ record, score: result.score, matched: result.matched });
	}
	hits.sort((left, right) => {
		if (right.score !== left.score) return right.score - left.score;
		if (left.record.kind === 'scene-object' && right.record.kind !== 'scene-object') return 1;
		if (right.record.kind === 'scene-object' && left.record.kind !== 'scene-object') return -1;
		return left.record.name.localeCompare(right.record.name);
	});
	return hits.slice(0, Math.max(1, limit));
}
