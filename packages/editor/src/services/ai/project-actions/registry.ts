import {
	PROJECT_ENTITY_TYPES,
	type ProjectActionOp,
	type ProjectActionParseResult,
	type ProjectActionProposal,
	type ProjectAttributeValue,
	type ProjectEntityType
} from './types.ts';

const ACTION_BLOCK_RE = /```yami-project\s*([\s\S]*?)```/i;
const MAX_OPS = 10;
const MAX_NAME_LENGTH = 64;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

const isEntityType = (value: unknown): value is ProjectEntityType =>
	typeof value === 'string' && (PROJECT_ENTITY_TYPES as readonly string[]).includes(value);

const readName = (value: unknown, errors: string[], path: string): string | null => {
	if (typeof value !== 'string') {
		errors.push(`${path} 必须是字符串`);
		return null;
	}
	const name = value.trim();
	if (!name) {
		errors.push(`${path} 不能为空`);
		return null;
	}
	if (name.length > MAX_NAME_LENGTH) {
		errors.push(`${path} 超过 ${MAX_NAME_LENGTH} 个字符`);
		return null;
	}
	if (/[/\\:*?"<>|]/.test(name)) {
		errors.push(`${path} 不能包含 / \\ : * ? " < > |`);
		return null;
	}
	return name;
};

const readId = (value: unknown, errors: string[], path: string): string | null => {
	if (typeof value !== 'string' || !value.trim()) {
		errors.push(`${path} 必须是非空字符串`);
		return null;
	}
	return value.trim();
};

const readAttributes = (
	value: unknown,
	errors: string[],
	path: string
): ProjectAttributeValue[] | undefined => {
	if (value === undefined) return undefined;
	if (!Array.isArray(value)) {
		errors.push(`${path} 必须是数组`);
		return undefined;
	}
	const out: ProjectAttributeValue[] = [];
	for (let i = 0; i < value.length; i++) {
		const item = value[i];
		if (!isRecord(item)) {
			errors.push(`${path}[${i}] 必须是对象`);
			continue;
		}
		if (typeof item.key !== 'string' || !item.key.trim()) {
			errors.push(`${path}[${i}].key 必须是非空字符串`);
			continue;
		}
		out.push({ key: item.key.trim(), value: item.value });
	}
	return out;
};

const readRecord = (
	value: unknown,
	errors: string[],
	path: string
): Record<string, unknown> | undefined => {
	if (value === undefined) return undefined;
	if (!isRecord(value)) {
		errors.push(`${path} 必须是对象`);
		return undefined;
	}
	return value;
};

const readOp = (value: unknown, index: number, errors: string[]): ProjectActionOp | null => {
	const path = `ops[${index}]`;
	if (!isRecord(value)) {
		errors.push(`${path} 必须是对象`);
		return null;
	}
	const op = value.op;
	const type = value.type;
	if (!isEntityType(type)) {
		errors.push(`${path}.type 只能是 ${PROJECT_ENTITY_TYPES.join('/')}`);
		return null;
	}
	switch (op) {
		case 'entity.create': {
			const name = readName(value.name, errors, `${path}.name`);
			const fields = readRecord(value.fields, errors, `${path}.fields`);
			const attributes = readAttributes(value.attributes, errors, `${path}.attributes`);
			let dir: string | undefined;
			if (value.dir !== undefined) {
				if (typeof value.dir === 'string') dir = value.dir;
				else errors.push(`${path}.dir 必须是字符串`);
			}
			if (!name) return null;
			return { op, type, name, dir, fields, attributes };
		}
		case 'entity.update': {
			const id = readId(value.id, errors, `${path}.id`);
			const patch = readRecord(value.patch, errors, `${path}.patch`);
			const attributes = readAttributes(value.attributes, errors, `${path}.attributes`);
			if (!id) return null;
			if (patch === undefined && attributes === undefined) {
				errors.push(`${path} 至少需要 patch 或 attributes`);
				return null;
			}
			if (patch !== undefined && Object.keys(patch).length === 0 && !attributes) {
				errors.push(`${path}.patch 不能为空`);
				return null;
			}
			return { op, type, id, patch, attributes };
		}
		case 'entity.rename': {
			const id = readId(value.id, errors, `${path}.id`);
			const name = readName(value.name, errors, `${path}.name`);
			if (!id || !name) return null;
			return { op, type, id, name };
		}
		case 'entity.delete': {
			const id = readId(value.id, errors, `${path}.id`);
			if (!id) return null;
			return { op, type, id };
		}
		default:
			errors.push(`${path}.op 未知：${String(op)}`);
			return null;
	}
};

export function parseProjectActions(text: string): ProjectActionParseResult {
	const match = ACTION_BLOCK_RE.exec(text);
	if (!match) return { body: text.trim(), proposal: null, errors: [] };
	const body = text.replace(match[0], '').trim();
	let json: unknown;
	try {
		json = JSON.parse(match[1].trim());
	} catch {
		return { body, proposal: null, errors: ['项目操作不是合法的 JSON'] };
	}
	if (!isRecord(json) || !Array.isArray(json.ops)) {
		return { body, proposal: null, errors: ['项目操作缺少 ops 数组'] };
	}
	const rawOps = json.ops.slice(0, MAX_OPS);
	if (rawOps.length === 0) {
		return { body, proposal: null, errors: ['项目操作列表为空'] };
	}
	const errors: string[] = [];
	const ops: ProjectActionOp[] = [];
	for (let i = 0; i < rawOps.length; i++) {
		const op = readOp(rawOps[i], i, errors);
		if (op) ops.push(op);
	}
	if (errors.length > 0) return { body, proposal: null, errors };
	const proposal: ProjectActionProposal = { ops };
	return { body, proposal, errors: [] };
}
