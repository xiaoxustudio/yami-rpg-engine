import { getInspectorStore } from '@app/stores/inspector';
import { getSceneStore } from '@app/stores/scene';
import { getUIStore } from '@app/stores/ui';
import { getActiveEventItem, getActiveTabId, getSelectedCommandInfo } from './context.ts';
import type { ProposalCommand } from './types.ts';

export const SCOPE_PREFIX = '@';

export const SUPPORTED_SCOPES = [
	{
		name: '当前事件',
		description: '当前打开的事件指令窗口中正在编辑的事件；解析为该事件的 id'
	},
	{
		name: '当前选择指令',
		description: '“执行内容”中当前选中的指令；解析为该指令的 id（行号随上下文提供）'
	},
	{
		name: '当前检查器对象',
		description: '检查器当前选中对象；解析为该对象的 presetId'
	},
	{
		name: '当前打开标签页',
		description: '编辑器当前激活的标签页文件；解析为该文件的 id'
	}
] as const;

export interface ScopeResolvers {
	currentEventId: () => { value?: string; reason?: string };
	currentSelectedCommandId: () => { value?: string; reason?: string };
	currentInspectorObjectId: () => { value?: string; reason?: string };
	currentTabId: () => { value?: string; reason?: string };
}

export interface ScopeResolution {
	commands: ProposalCommand[];
	errors: string[];
}

interface InspectorLike {
	[k: string]: unknown;
}

const getInspectorObject = (): InspectorLike | null => {
	try {
		const store = getInspectorStore();
		return (store.getInspector?.() as InspectorLike | null) ?? null;
	} catch {
		return null;
	}
};

const presetOf = (target: unknown): string => {
	if (!target || typeof target !== 'object') return '';
	const value = target as Record<string, unknown>;
	for (const key of ['presetId', 'id']) {
		const candidate = value[key];
		if (typeof candidate === 'string' && candidate.length > 0) return candidate;
	}
	const data = value.data;
	if (data && typeof data === 'object') {
		const dataValue = data as Record<string, unknown>;
		for (const key of ['presetId', 'id']) {
			const candidate = dataValue[key];
			if (typeof candidate === 'string' && candidate.length > 0) return candidate;
		}
	}
	return '';
};

const defaultResolvers = (): ScopeResolvers => ({
	currentEventId: () => {
		const item = getActiveEventItem();
		if (!item || !item.id) {
			return { reason: '请先打开事件指令窗口并选中一个事件' };
		}
		return { value: item.id };
	},
	currentSelectedCommandId: () => {
		const selected = getSelectedCommandInfo();
		if (!selected || !selected.id) {
			return { reason: '请先在“执行内容”中选中一条指令' };
		}
		return { value: selected.id };
	},
	currentTabId: () => {
		const id = getActiveTabId();
		if (!id) return { reason: '当前没有激活的标签页' };
		return { value: id };
	},
	currentInspectorObjectId: () => {
		try {
			const uiTarget = getUIStore().target;
			const uiPreset = presetOf(uiTarget);
			if (uiPreset) return { value: uiPreset };
		} catch {
			// UI 窗口未挂载时继续尝试其他来源
		}
		try {
			const sceneTarget = getSceneStore().target;
			const scenePreset = presetOf(sceneTarget);
			if (scenePreset) return { value: scenePreset };
		} catch {
			// 场景窗口未挂载时继续尝试其他来源
		}
		const inspector = getInspectorObject();
		if (!inspector) return { reason: '请先打开检查器并选中一个对象' };
		const candidates = new Set<string>();
		for (const value of Object.values(inspector)) {
			const preset = presetOf((value as { target?: unknown } | null)?.target);
			if (preset) candidates.add(preset);
		}
		if (candidates.size === 0) return { reason: '请先在检查器中选中一个对象' };
		if (candidates.size > 1) return { reason: '检查器当前选中的对象不唯一，请重新选中' };
		return { value: [...candidates][0] };
	}
});

export interface ScopeStatus {
	name: string;
	description: string;
	active: boolean;
	reason: string;
}

export function getScopeStatuses(): ScopeStatus[] {
	const resolvers = defaultResolvers();
	return SUPPORTED_SCOPES.map((scope) => {
		const resolve = resolverOf(scope.name, resolvers);
		const result = resolve ? resolve() : { reason: '不支持的作用域' };
		return {
			name: scope.name,
			description: scope.description,
			active: 'value' in result && Boolean(result.value),
			reason: result.reason ?? ''
		};
	});
}

const resolverOf = (name: string, resolvers: ScopeResolvers) => {
	switch (name) {
		case '当前事件':
			return resolvers.currentEventId;
		case '当前选择指令':
			return resolvers.currentSelectedCommandId;
		case '当前检查器对象':
			return resolvers.currentInspectorObjectId;
		case '当前打开标签页':
			return resolvers.currentTabId;
		default:
			return null;
	}
};

const resolveValue = (
	value: unknown,
	resolvers: ScopeResolvers,
	errors: string[],
	path: string
): unknown => {
	if (typeof value === 'string') {
		if (!value.startsWith(SCOPE_PREFIX)) return value;
		const name = value.slice(SCOPE_PREFIX.length);
		const resolve = resolverOf(name, resolvers);
		if (!resolve) {
			errors.push(`${path} 使用了无法识别的作用域 ${value}`);
			return value;
		}
		const result = resolve();
		if (!result.value) {
			errors.push(`${value} 当前不可用：${result.reason ?? '上下文缺失'}`);
			return value;
		}
		return result.value;
	}
	if (Array.isArray(value)) {
		return value.map((item, index) =>
			resolveValue(item, resolvers, errors, `${path}[${index}]`)
		);
	}
	if (value !== null && typeof value === 'object') {
		const out: Record<string, unknown> = {};
		for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
			out[key] = resolveValue(child, resolvers, errors, `${path}.${key}`);
		}
		return out;
	}
	return value;
};

const resolveCommand = (
	command: ProposalCommand,
	resolvers: ScopeResolvers,
	errors: string[],
	path: string
): ProposalCommand => ({
	...command,
	params: resolveValue(command.params ?? {}, resolvers, errors, `${path}.params`) as Record<
		string,
		unknown
	>,
	...(Array.isArray(command.commands)
		? {
				commands: command.commands.map((child, index) =>
					resolveCommand(child, resolvers, errors, `${path}.commands[${index}]`)
				)
			}
		: {})
});

export function resolveScopeReferences(
	commands: ProposalCommand[],
	resolvers: ScopeResolvers = defaultResolvers()
): ScopeResolution {
	const errors: string[] = [];
	const resolved = commands.map((command, index) =>
		resolveCommand(command, resolvers, errors, `commands[${index}]`)
	);
	return { commands: resolved, errors };
}
