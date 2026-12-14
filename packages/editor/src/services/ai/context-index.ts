import { Data } from '@app/data/data-object.ts';
import { getResourceIndexRecords } from './resource-index/index.ts';
import type { AiContextFile } from './types.ts';

export const ASSET_DRAG_MIME = 'application/x-yami-asset-paths';
const MAX_CONTEXT_FILES = 24;
const MAX_SUMMARY = 180;

const normalizePath = (path: string): string =>
	path
		.replace(/\\/g, '/')
		.replace(/^\.?\//, '')
		.replace(/\/+$/, '');

const basenameOf = (path: string): string => {
	const name = path.slice(path.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot > 0 ? name.slice(0, dot) : name;
};

interface AssetDragPayload {
	paths?: unknown;
	folders?: unknown;
}

const readPathList = (value: unknown): string[] => {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
};

export function parseAssetDragPaths(dataTransfer: Pick<DataTransfer, 'getData'>): string[] {
	let raw = '';
	try {
		raw = dataTransfer.getData(ASSET_DRAG_MIME);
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
	const folders = new Set(
		readPathList((parsed as AssetDragPayload | null)?.folders).map(normalizePath)
	);
	const paths = Array.isArray(parsed)
		? readPathList(parsed)
		: readPathList((parsed as AssetDragPayload | null)?.paths);
	return [...new Set(paths.map(normalizePath))].filter((path) => !folders.has(path));
}

interface ManifestEntry {
	path?: unknown;
	file?: { basename?: unknown; type?: unknown };
}

const manifestEntryOf = (path: string): { id: string; entry: ManifestEntry } | null => {
	const manifest = Data.manifest as
		| { guidMap?: Record<string, ManifestEntry | undefined> }
		| null
		| undefined;
	for (const [id, entry] of Object.entries(manifest?.guidMap ?? {})) {
		const entryPath = entry && typeof entry.path === 'string' ? entry.path : '';
		if (normalizePath(entryPath) === path) return { id, entry: entry! };
	}
	return null;
};

export function resolveContextFile(path: string): AiContextFile | null {
	const normalized = normalizePath(path);
	if (!normalized) return null;
	try {
		const records = getResourceIndexRecords();
		const record =
			records.find(
				(item) => normalizePath(item.path) === normalized && item.kind !== 'scene-object'
			) ?? records.find((item) => normalizePath(item.path) === normalized);
		if (record) {
			return {
				path: normalizePath(record.path) || normalized,
				id: record.id,
				kind: record.kind,
				name: record.name || basenameOf(normalized),
				summary: record.summary
			};
		}
	} catch {
		void 0;
	}
	const found = manifestEntryOf(normalized);
	if (!found) {
		return { path: normalized, kind: 'file', name: basenameOf(normalized) };
	}
	const basename = found.entry.file?.basename;
	const kind = found.entry.file?.type;
	return {
		path: typeof found.entry.path === 'string' ? found.entry.path : normalized,
		id: found.id,
		kind: typeof kind === 'string' ? kind : 'file',
		name: typeof basename === 'string' && basename ? basename : basenameOf(normalized)
	};
}

export function resolveContextFiles(paths: string[]): AiContextFile[] {
	const files: AiContextFile[] = [];
	const seen = new Set<string>();
	for (const path of paths) {
		const file = resolveContextFile(path);
		if (!file || seen.has(file.path)) continue;
		seen.add(file.path);
		files.push(file);
		if (files.length >= MAX_CONTEXT_FILES) break;
	}
	return files;
}

export function formatContextIndex(files: AiContextFile[]): string {
	if (files.length === 0) return '';
	const lines = [
		'## 用户上下文索引',
		'以下文件或对象由用户拖入 AI 窗口，作为本轮及后续回答的显式上下文；相关内容优先参考这些条目。'
	];
	for (const file of files.slice(0, MAX_CONTEXT_FILES)) {
		const kind = file.kind || 'file';
		const name = file.name || file.id || file.path;
		const id = file.id ? `（id: ${file.id}）` : '';
		lines.push(`- [${kind}] ${name}${id}：${file.path}`);
		const summary = (file.summary ?? '').replace(/\s+/g, ' ').trim();
		if (summary) {
			lines.push(
				`  摘要：${summary.length > MAX_SUMMARY ? `${summary.slice(0, MAX_SUMMARY)}…` : summary}`
			);
		}
	}
	lines.push(
		'索引只提供路径和摘要；需要完整内容时用 yami-query 读取对应文件，不要猜测文件或对象内容。'
	);
	return lines.join('\n');
}
