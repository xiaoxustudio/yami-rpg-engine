import type { AiContextFile } from './types.ts';

export const OBJECT_DRAG_MIME = 'application/x-yami-objects';

export type ObjectAssetType = 'scene' | 'ui' | 'animation' | 'particle' | 'other';

export interface ObjectDragRef {
	assetType: ObjectAssetType;
	assetId?: string;
	assetPath?: string;
	kind: string;
	id: string;
	name: string;
	className?: string;
	objectPath?: string[];
	summary?: string;
}

export function objectDragRef(input: ObjectDragRef): ObjectDragRef {
	return {
		...input,
		objectPath: input.objectPath?.filter(Boolean)
	};
}

export function writeObjectDrag(event: DragEvent, refs: ObjectDragRef[]): void {
	if (!event.dataTransfer || refs.length === 0) return;
	event.dataTransfer.effectAllowed = 'copyMove';
	event.dataTransfer.setData(OBJECT_DRAG_MIME, JSON.stringify(refs.slice(0, 24)));
}

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

export function parseObjectDrag(dataTransfer: Pick<DataTransfer, 'getData'>): ObjectDragRef[] {
	let raw = '';
	try {
		raw = dataTransfer.getData(OBJECT_DRAG_MIME);
	} catch {
		return [];
	}
	if (!raw) return [];
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return [];
	}
	if (!Array.isArray(parsed)) return [];
	const refs: ObjectDragRef[] = [];
	const seen = new Set<string>();
	for (const value of parsed.slice(0, 24)) {
		if (value === null || typeof value !== 'object') continue;
		const item = value as Record<string, unknown>;
		const kind = asString(item.kind);
		const name = asString(item.name);
		if (!kind || !name) continue;
		const assetType = asString(item.assetType) as ObjectAssetType;
		const id = asString(item.id) || name;
		const key = `${assetType}:${asString(item.assetId)}:${id}:${kind}`;
		if (seen.has(key)) continue;
		seen.add(key);
		refs.push(
			objectDragRef({
				assetType: assetType || 'other',
				assetId: asString(item.assetId) || undefined,
				assetPath: asString(item.assetPath) || undefined,
				kind,
				id,
				name,
				className: asString(item.className) || undefined,
				objectPath: Array.isArray(item.objectPath)
					? item.objectPath.filter((part): part is string => typeof part === 'string')
					: undefined,
				summary: asString(item.summary) || undefined
			})
		);
	}
	return refs;
}

export function resolveObjectContextFiles(refs: ObjectDragRef[]): AiContextFile[] {
	return refs.map((ref) => ({
		key: `object:${ref.assetType}:${ref.assetId ?? ''}:${ref.id}`,
		path: ref.assetPath || ref.kind,
		id: ref.id,
		kind: ref.kind,
		name: ref.name,
		summary: ref.summary
	}));
}
