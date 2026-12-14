export const PROJECT_ENTITY_TYPES = [
	'actor',
	'skill',
	'item',
	'equipment',
	'state',
	'trigger',
	'event'
] as const;

export type ProjectEntityType = (typeof PROJECT_ENTITY_TYPES)[number];

export const PROJECT_ASSET_TYPES = ['scene', 'ui'] as const;
export type ProjectAssetType = (typeof PROJECT_ASSET_TYPES)[number];

export const PROJECT_ATTRIBUTE_TYPES = ['boolean', 'number', 'string', 'enum'] as const;
export type ProjectAttributeType = (typeof PROJECT_ATTRIBUTE_TYPES)[number];

export interface ProjectAttributeValue {
	key: string;
	value: unknown;
}

export interface ProjectCreateOp {
	op: 'entity.create';
	type: ProjectEntityType;
	name: string;
	dir?: string;
	fields?: Record<string, unknown>;
	attributes?: ProjectAttributeValue[];
}

export interface ProjectUpdateOp {
	op: 'entity.update';
	type: ProjectEntityType;
	id: string;
	patch?: Record<string, unknown>;
	attributes?: ProjectAttributeValue[];
}

export interface ProjectRenameOp {
	op: 'entity.rename';
	type: ProjectEntityType;
	id: string;
	name: string;
}

export interface ProjectDeleteOp {
	op: 'entity.delete';
	type: ProjectEntityType;
	id: string;
}

export interface ProjectAttributeCreateOp {
	op: 'attribute.create';
	group: string;
	key: string;
	name: string;
	type: ProjectAttributeType;
	enum?: string;
	note?: string;
	folder?: string;
}

export interface ProjectAttributeUpdateOp {
	op: 'attribute.update';
	id: string;
	patch: Record<string, unknown>;
}

export interface ProjectAttributeDeleteOp {
	op: 'attribute.delete';
	id: string;
}

export interface ProjectObjectCreateOp {
	op: 'object.create';
	assetType: ProjectAssetType;
	assetId: string;
	class: string;
	name?: string;
	parentPresetId?: string;
	parentName?: string;
	x?: number;
	y?: number;
	fields?: Record<string, unknown>;
}

export interface ProjectObjectUpdateOp {
	op: 'object.update';
	assetType: ProjectAssetType;
	assetId: string;
	presetId: string;
	patch: Record<string, unknown>;
}

export interface ProjectObjectDeleteOp {
	op: 'object.delete';
	assetType: ProjectAssetType;
	assetId: string;
	presetId: string;
}

export type ProjectActionOp =
	| ProjectCreateOp
	| ProjectUpdateOp
	| ProjectRenameOp
	| ProjectDeleteOp
	| ProjectAttributeCreateOp
	| ProjectAttributeUpdateOp
	| ProjectAttributeDeleteOp
	| ProjectObjectCreateOp
	| ProjectObjectUpdateOp
	| ProjectObjectDeleteOp;

export interface ProjectActionProposal {
	ops: ProjectActionOp[];
}

export interface ProjectActionResult {
	op: string;
	target: string;
	ok: boolean;
	message?: string;
}

export interface ProjectActionWait {
	kind: 'close-event' | 'close-attribute';
	opIndex: number;
	id: string;
	name: string;
	reason: string;
}

export interface ProjectActionExecutionResult {
	status: 'done' | 'waiting';
	results: ProjectActionResult[];
	wait?: ProjectActionWait;
}

export interface ProjectActionParseResult {
	body: string;
	proposal: ProjectActionProposal | null;
	errors: string[];
}
