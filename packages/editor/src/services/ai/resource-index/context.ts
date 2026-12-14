import { resourceLabel } from './collect.ts';
import type { ResourceIndexStatus, ResourceSearchHit } from './types.ts';

const KIND_ORDER = [
	'actor',
	'scene',
	'scene-object',
	'tileset',
	'autotile',
	'variable',
	'item',
	'skill',
	'state',
	'equipment',
	'trigger',
	'event',
	'script',
	'ui',
	'animation',
	'particle',
	'team',
	'attribute',
	'enumeration',
	'project'
] as const;

const formatCounts = (status: ResourceIndexStatus): string =>
	KIND_ORDER.map((kind) => {
		const count = status.counts[kind] ?? 0;
		return count > 0 ? `${resourceLabel(kind)} ${count}` : '';
	})
		.filter(Boolean)
		.join(' · ');

const formatHit = (hit: ResourceSearchHit, index: number): string => {
	const record = hit.record;
	const lines = [
		`${index + 1}. [${record.kind}] ${record.name || record.id}（id: ${record.id}）`
	];
	if (record.path && record.path !== record.id) lines.push(`   路径：${record.path}`);
	if (record.summary) {
		const summary =
			record.summary.length > 260 ? `${record.summary.slice(0, 260)}…` : record.summary;
		lines.push(`   ${summary}`);
	}
	return lines.join('\n');
};

export function formatResourceContext(
	hits: ResourceSearchHit[],
	status: ResourceIndexStatus
): string {
	const header = [
		'## 项目资源索引',
		`状态：${status.state === 'building' ? '构建中' : '就绪'}；总记录 ${status.total}`,
		`分类：${formatCounts(status) || '无'}`
	];
	const parts = [header.join('\n')];
	if (hits.length === 0) {
		parts.push('索引中未找到与当前问题匹配的资源；不要编造资源 id 或名称。');
		return parts.join('\n');
	}
	parts.push('### 命中资源');
	for (let index = 0; index < hits.length; index++) {
		parts.push(formatHit(hits[index], index));
	}
	parts.push(
		'索引只提供摘要；需要完整事件或图块内容时用 yami-query 读取对应文件，不要猜测字段。'
	);
	return parts.join('\n');
}
