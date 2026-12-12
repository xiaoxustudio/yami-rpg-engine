import { reactive } from 'vue';
import { Data } from '@app/data/data-object.ts';
import { getAiConfig } from '@app/services/ai/config.ts';
import { buildSummary, collectBasicRecords, makeRecord } from './collect.ts';
import { formatResourceContext } from './context.ts';
import { loadResourceDetail } from './detail.ts';
import { hasResourceIntent, searchRecords } from './search.ts';
import { tokenize } from './tokens.ts';
import type {
	ResourceIndexStatus,
	ResourceKind,
	ResourceRecord,
	ResourceSearchHit
} from './types.ts';

interface ResourceIndexSnapshot {
	records: Map<string, ResourceRecord>;
	byKind: Map<ResourceKind, Set<string>>;
	postings: Map<string, Set<string>>;
	signature: string;
	builtAt: number;
	dirty: boolean;
}

const status = reactive<ResourceIndexStatus>({
	state: 'idle',
	total: 0,
	counts: {},
	builtAt: 0,
	progress: { done: 0, total: 0 },
	error: ''
});

export const resourceIndexStatus: ResourceIndexStatus = status;

let snapshot: ResourceIndexSnapshot | null = null;
let richPromise: Promise<void> | null = null;
let listenersBound = false;
let generation = 0;

const signatureOf = (): string => {
	const manifest = Data.manifest as unknown as
		| { guidMap?: Record<string, { path?: unknown }> }
		| null
		| undefined;
	const paths = Object.values(manifest?.guidMap ?? {})
		.map((entry) => (typeof entry.path === 'string' ? entry.path : ''))
		.filter(Boolean)
		.sort();
	const extra = [
		Array.isArray(Data.autotiles) ? Data.autotiles.length : 0,
		Array.isArray(Data.variables) ? Data.variables.length : 0,
		Array.isArray(Data.teams?.list) ? Data.teams.list.length : 0
	].join(':');
	let hash = 0x811c9dc5;
	const text = paths.join('|');
	for (let index = 0; index < text.length; index++) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return `${paths.length}:${extra}:${(hash >>> 0).toString(16)}`;
};

const addPostings = (target: ResourceIndexSnapshot, record: ResourceRecord): void => {
	for (const token of record.tokens) {
		let bucket = target.postings.get(token);
		if (!bucket) {
			bucket = new Set();
			target.postings.set(token, bucket);
		}
		bucket.add(record.key);
	}
	let kindBucket = target.byKind.get(record.kind);
	if (!kindBucket) {
		kindBucket = new Set();
		target.byKind.set(record.kind, kindBucket);
	}
	kindBucket.add(record.key);
};

const syncStatus = (): void => {
	const counts: Partial<Record<ResourceKind, number>> = {};
	let total = 0;
	if (snapshot) {
		for (const record of snapshot.records.values()) {
			counts[record.kind] = (counts[record.kind] ?? 0) + 1;
			total += 1;
		}
		status.builtAt = snapshot.builtAt;
	}
	status.total = total;
	status.counts = counts;
};

const rebuildBasic = (force = false, preserveDetails = true): ResourceIndexSnapshot => {
	const signature = signatureOf();
	if (snapshot && !force && !snapshot.dirty && snapshot.signature === signature) {
		return snapshot;
	}
	const previous = snapshot;
	const records = collectBasicRecords();
	const next: ResourceIndexSnapshot = {
		records: new Map(),
		byKind: new Map(),
		postings: new Map(),
		signature,
		builtAt: Date.now(),
		dirty: false
	};
	for (const record of records) {
		const old = previous?.records.get(record.key);
		if (old?.source.loaded && preserveDetails) {
			record.fields = { ...old.fields, ...record.fields };
			record.source.loaded = true;
			record.summary = buildSummary(record.kind, record.name, record.fields);
			record.tokens = tokenize(
				[record.id, record.name, record.path, ...record.aliases].join(' ')
			);
		}
		next.records.set(record.key, record);
		addPostings(next, record);
	}
	if (previous) {
		for (const old of previous.records.values()) {
			if (old.kind !== 'scene-object' || next.records.has(old.key)) continue;
			const sceneId = typeof old.fields.sceneId === 'string' ? old.fields.sceneId : '';
			if (sceneId && !next.records.has(`scene:${sceneId}`)) continue;
			if (preserveDetails) {
				next.records.set(old.key, old);
				addPostings(next, old);
			}
		}
	}
	snapshot = next;
	if (status.state !== 'building') status.state = 'ready';
	syncStatus();
	return next;
};

const ensureBasic = (): ResourceIndexSnapshot => {
	if (!snapshot) return rebuildBasic();
	return rebuildBasic();
};

const applyDetail = (
	record: ResourceRecord,
	detail: Awaited<ReturnType<typeof loadResourceDetail>>,
	buildId: number
): void => {
	if (!detail || !snapshot || buildId !== generation) return;
	const current = snapshot.records.get(record.key);
	if (!current) return;
	current.fields = { ...current.fields, ...detail.fields };
	current.source.loaded = true;
	current.summary = buildSummary(current.kind, current.name, current.fields);
	current.tokens = tokenize(
		[current.id, current.name, current.path, ...current.aliases].join(' ')
	);
	current.updatedAt = Date.now();
	addPostings(snapshot, current);
	if (current.kind === 'tileset' && Array.isArray(current.fields.templates)) {
		for (const template of current.fields.templates) {
			if (typeof template !== 'string') continue;
			const autotile = snapshot.records.get(`autotile:${template}`);
			if (!autotile) continue;
			const references = Array.isArray(autotile.fields.referencedBy)
				? (autotile.fields.referencedBy as string[])
				: [];
			if (!references.includes(current.name)) {
				autotile.fields.referencedBy = [...references, current.name];
				autotile.summary = buildSummary(autotile.kind, autotile.name, autotile.fields);
			}
		}
	}
	for (const object of detail.objects ?? []) {
		const key = `scene-object:${object.id}`;
		if (snapshot.records.has(key)) continue;
		const child = makeRecord(
			'scene-object',
			object.id,
			object.name,
			object.path,
			{ ...object.fields, path: object.path },
			true
		);
		child.source.path = current.path;
		child.source.guid = current.source.guid;
		snapshot.records.set(key, child);
		addPostings(snapshot, child);
	}
};

const RICH_KINDS = new Set<ResourceKind>([
	'actor',
	'scene',
	'tileset',
	'item',
	'skill',
	'state',
	'equipment',
	'trigger',
	'event',
	'script',
	'animation',
	'particle'
]);

const startRichBuild = (): Promise<void> => {
	if (richPromise) return richPromise;
	const buildId = generation;
	richPromise = (async () => {
		const current = ensureBasic();
		const targets = [...current.records.values()]
			.filter(
				(record) =>
					RICH_KINDS.has(record.kind) &&
					!record.source.loaded &&
					record.source.path.length > 0
			)
			.slice(0, 300);
		status.state = 'building';
		status.progress = { done: 0, total: targets.length };
		let done = 0;
		const processTarget = async (record: ResourceRecord): Promise<void> => {
			if (buildId !== generation) return;
			try {
				const detail = await loadResourceDetail(record);
				applyDetail(record, detail, buildId);
			} catch {
				return;
			} finally {
				done += 1;
				if (buildId === generation) {
					status.progress = { done, total: done + targets.length };
				}
			}
		};
		const runBatch = async (): Promise<void> => {
			const batch = targets.splice(0, 4);
			if (batch.length === 0) return;
			await Promise.all(batch.map(processTarget));
			await runBatch();
		};
		await runBatch();
		if (buildId !== generation) return;
		status.state = 'ready';
		status.progress = { done, total: done };
		syncStatus();
	})().finally(() => {
		if (generation === buildId) richPromise = null;
	});
	return richPromise;
};

const bindListeners = (): void => {
	if (listenersBound || typeof window === 'undefined') return;
	listenersBound = true;
	window.addEventListener('datachange', () => {
		if (snapshot) snapshot.dirty = true;
	});
	window.addEventListener('resourcechange', () => {
		if (snapshot) snapshot.dirty = true;
	});
};

export function bootstrapResourceIndex(): void {
	bindListeners();
	if (import.meta.env.MODE === 'test') return;
	if (!getAiConfig().autoResourceIndex) return;
	ensureBasic();
	void startRichBuild();
}

export async function rebuildResourceIndex(): Promise<void> {
	bindListeners();
	if (richPromise) await richPromise;
	rebuildBasic(true, false);
	await startRichBuild();
}

export function resetResourceIndex(): void {
	generation += 1;
	snapshot = null;
	richPromise = null;
	status.state = 'idle';
	status.total = 0;
	status.counts = {};
	status.builtAt = 0;
	status.progress = { done: 0, total: 0 };
	status.error = '';
}

export function markResourceIndexDirty(): void {
	if (snapshot) snapshot.dirty = true;
}

export function getResourceIndexRecords(): ResourceRecord[] {
	return [...ensureBasic().records.values()];
}

export function buildResourceContext(query: string): string {
	const config = getAiConfig();
	if (!snapshot && !config.autoResourceIndex) return '';
	const current = ensureBasic();
	const hits: ResourceSearchHit[] = searchRecords([...current.records.values()], query, 6);
	if (hits.length === 0 && !hasResourceIntent(query)) return '';
	if (hits.length > 0 && !hasResourceIntent(query) && hits[0].score < 55) return '';
	return formatResourceContext(hits, status);
}
