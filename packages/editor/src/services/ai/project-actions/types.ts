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

export type ProjectActionOp = ProjectCreateOp | ProjectUpdateOp | ProjectRenameOp | ProjectDeleteOp;

export interface ProjectActionProposal {
	ops: ProjectActionOp[];
}

export interface ProjectActionResult {
	op: string;
	target: string;
	ok: boolean;
	message?: string;
}

export interface ProjectActionParseResult {
	body: string;
	proposal: ProjectActionProposal | null;
	errors: string[];
}
