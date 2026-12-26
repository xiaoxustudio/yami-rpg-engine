import type { ContributionOf, Disposable, ExtensionPointId } from '@open-yami/plugin-sdk';
import { OPTIONAL_ID_POINTS, contributionKey } from '@open-yami/plugin-sdk';

export class DuplicateContributionError extends Error {
	readonly point: ExtensionPointId;
	readonly id: string;

	constructor(point: ExtensionPointId, id: string) {
		super(`[yami] duplicate contribution "${id}" in extension point "${point}"`);
		this.name = 'DuplicateContributionError';
		this.point = point;
		this.id = id;
	}
}

export interface ContributionRecord<T = unknown> {
	readonly point: ExtensionPointId;
	readonly id: string;
	readonly pluginId: string;
	readonly contribution: T;
	readonly declarative: boolean;
	readonly order: number;
	readonly sequence: number;
}

export interface RegistryRegisterOptions {
	declarative?: boolean;
}

function orderOf(contribution: unknown): number {
	if (!contribution || typeof contribution !== 'object') return 0;
	const record = contribution as { order?: unknown; priority?: unknown };
	if (typeof record.order === 'number' && Number.isFinite(record.order)) return record.order;
	if (typeof record.priority === 'number' && Number.isFinite(record.priority))
		return record.priority;
	return 0;
}

export class ExtensionRegistry {
	private readonly points = new Map<string, Map<string, ContributionRecord>>();
	private readonly listeners = new Set<() => void>();
	private sequence = 0;
	private readonly autoSequence = new Map<string, number>();

	register<K extends ExtensionPointId>(
		point: K,
		contribution: ContributionOf<K>,
		pluginId: string,
		options: RegistryRegisterOptions = {}
	): Disposable {
		const declarative = options.declarative === true;
		const entries = this.pointMap(point);
		let key = contributionKey(point, contribution);
		if (key === null) {
			if (!OPTIONAL_ID_POINTS.includes(point)) {
				throw new Error(`[yami] contribution in "${point}" is missing an id`);
			}
			const counterKey = `${pluginId}:${point}`;
			const next = this.autoSequence.get(counterKey) ?? 0;
			this.autoSequence.set(counterKey, next + 1);
			key = `${pluginId}:${point}:${next}`;
		}
		const existing = entries.get(key);
		if (existing && existing.pluginId !== pluginId) {
			throw new DuplicateContributionError(point, key);
		}
		// A declarative (re)index never replaces a live runtime contribution of the same owner.
		if (existing && declarative && !existing.declarative) {
			return { dispose: () => undefined };
		}
		const mergeBase =
			existing && existing.declarative && !declarative ? existing.contribution : undefined;
		const storedContribution =
			typeof mergeBase === 'object' &&
			mergeBase !== null &&
			typeof contribution === 'object' &&
			contribution !== null
				? { ...mergeBase, ...contribution }
				: (contribution as unknown);
		const record: ContributionRecord = {
			point,
			id: key,
			pluginId,
			contribution: storedContribution,
			declarative,
			order: orderOf(storedContribution),
			sequence: existing ? existing.sequence : this.sequence++
		};
		entries.set(key, record);
		this.emitChange();
		return {
			dispose: () => {
				if (entries.get(key) !== record) return;
				entries.delete(key);
				this.emitChange();
			}
		};
	}

	list<K extends ExtensionPointId>(point: K): ContributionRecord<ContributionOf<K>>[] {
		const entries = this.pointMap(point);
		return [...entries.values()].sort(
			(left, right) => left.order - right.order || left.sequence - right.sequence
		) as ContributionRecord<ContributionOf<K>>[];
	}

	get<K extends ExtensionPointId>(
		point: K,
		id: string
	): ContributionRecord<ContributionOf<K>> | undefined {
		return this.pointMap(point).get(id) as ContributionRecord<ContributionOf<K>> | undefined;
	}

	has(point: ExtensionPointId, id: string): boolean {
		return this.pointMap(point).has(id);
	}

	removePlugin(pluginId: string, kind: 'runtime' | 'declarative' | 'all' = 'all'): number {
		let removed = 0;
		for (const entries of this.points.values()) {
			for (const [key, record] of entries) {
				if (record.pluginId !== pluginId) continue;
				if (kind !== 'all' && (kind === 'runtime') === record.declarative) continue;
				entries.delete(key);
				removed++;
			}
		}
		if (removed > 0) this.emitChange();
		return removed;
	}

	subscribe(listener: () => void): Disposable {
		this.listeners.add(listener);
		return {
			dispose: () => {
				this.listeners.delete(listener);
			}
		};
	}

	clear(): void {
		this.points.clear();
		this.listeners.clear();
	}

	private pointMap(point: string): Map<string, ContributionRecord> {
		let entries = this.points.get(point);
		if (!entries) {
			entries = new Map();
			this.points.set(point, entries);
		}
		return entries;
	}

	private emitChange(): void {
		for (const listener of Array.from(this.listeners)) {
			try {
				listener();
			} catch (error) {
				console.error('[yami] registry listener failed:', error);
			}
		}
	}
}
