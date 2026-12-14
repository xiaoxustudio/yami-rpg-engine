export type ResourceKind =
	| 'actor'
	| 'scene'
	| 'scene-object'
	| 'tileset'
	| 'autotile'
	| 'item'
	| 'skill'
	| 'state'
	| 'equipment'
	| 'trigger'
	| 'event'
	| 'script'
	| 'ui'
	| 'animation'
	| 'particle'
	| 'variable'
	| 'team'
	| 'attribute'
	| 'enumeration'
	| 'project';

export interface ResourceRecord {
	key: string;
	kind: ResourceKind;
	id: string;
	name: string;
	path: string;
	aliases: string[];
	tokens: string[];
	summary: string;
	fields: Record<string, unknown>;
	source: {
		guid: string;
		path: string;
		loaded: boolean;
	};
	updatedAt: number;
}

export interface ResourceSearchHit {
	record: ResourceRecord;
	score: number;
	matched: string[];
}

export interface ResourceIndexStatus {
	state: 'idle' | 'building' | 'ready' | 'error';
	total: number;
	counts: Partial<Record<ResourceKind, number>>;
	builtAt: number;
	progress: {
		done: number;
		total: number;
	};
	error: string;
}

export interface ResourceDetail {
	fields: Record<string, unknown>;
	summary: string;
	objects?: Array<{
		id: string;
		name: string;
		path: string;
		fields: Record<string, unknown>;
	}>;
}
