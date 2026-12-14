import { engineNodeHandleOf, type EngineNodeHandle } from './engine-node-handle';
import { queryElementsByIds } from '@app/utils/dom';

/**
 * 「引擎骨架节点」小表的通用实现。
 *
 * 背景：一批**长期存在、单实例**的骨架节点（布局骨架、UI 引擎、精灵面板……）原本登记进
 * 共享注册表，引擎再按 id 去摸。它们其实各自只有一个主人，所以换成这种**类型化小表**：
 *
 *   - 组件挂载时 `set(key, target)`、卸载时 `clear(key, target)`；
 *   - 引擎侧 `get(key)` / `pick(key)` 仍返回根元素（兼容旧站点）；
 *   - 新站点用 `getHandle(key)` / `pickHandle(key)` 拿 `EngineNodeHandle`，按能力调用。
 *
 * `pick` 还会按稳定 id 兜底 —— 引擎初始化可能早于组件挂载，这条兜底是刻意的，不要删
 * （删了会变成竞态 bug）。
 */
export interface SkeletonTable<K extends string> {
	/** 键 → 稳定 DOM id（兜底查询与排查用）。 */
	readonly ids: Record<K, string>;
	/** 组件挂载时登记自己拥有的节点/控件。 */
	set(key: K, target: unknown): void;
	/** 组件卸载时注销（只在仍是自己那一份时清）。 */
	clear(key: K, target: unknown): void;
	/** 引擎侧读取根元素（兼容旧站点，可能为 null：还没挂载）。 */
	get(key: K): HTMLElement | null;
	/** 读取根元素，取不到时按 id 兜底查询。 */
	pick(key: K): HTMLElement | null;
	/** 引擎侧读取句柄（新站点）。 */
	getHandle(key: K): EngineNodeHandle | null;
	/** 读取句柄，取不到时按 id 兜底。 */
	pickHandle(key: K): EngineNodeHandle | null;
	/** 读取组件登记时的原始目标（可能是组件实例，能力在它上面）。 */
	getTarget(key: K): unknown;
	/**
	 * 组件作用域：`bind(key)` 直接当模板 `:ref` 用，`dispose()` 在 `onUnmounted` 里调。
	 * 适合「一个组件登记一批节点」的场景，省掉一堆具名 ref。
	 */
	scoped(): { bind(key: K): (target: unknown) => void; dispose(): void };
}

/** 建一张骨架节点表。 */
export const createSkeletonTable = <K extends string>(ids: Record<K, string>): SkeletonTable<K> => {
	const nodes: Partial<Record<K, EngineNodeHandle>> = {};
	const targets: Partial<Record<K, unknown>> = {};

	const elementOfTarget = (key: K, target: unknown): HTMLElement | null =>
		target == null ? null : engineNodeHandleOf(target, ids[key]).element();

	const set = (key: K, target: unknown): void => {
		if (target == null) {
			delete nodes[key];
			delete targets[key];
			return;
		}
		nodes[key] = engineNodeHandleOf(target, ids[key]);
		targets[key] = target;
	};

	const clear = (key: K, target: unknown): void => {
		const current = nodes[key];
		if (!current || target == null) return;
		if (current.element() === elementOfTarget(key, target)) {
			delete nodes[key];
			if (targets[key] === target) delete targets[key];
		}
	};

	const get = (key: K): HTMLElement | null => nodes[key]?.element() ?? null;

	const pick = (key: K): HTMLElement | null => {
		const node = nodes[key]?.element() ?? null;
		// 优先交**已挂载**的节点：懒挂载的页面会先 unmount 再 mount，期间表里还留着
		// detached 元素（宽高 0）。没有挂载版本时退回表里的节点（引擎侧用
		// isConnected 判断就绪，例如 ui-file.open / waitForUiElements）。
		if (node?.isConnected) return node;
		return queryElementsByIds([ids[key]])[0] ?? node ?? null;
	};

	const getHandle = (key: K): EngineNodeHandle | null => nodes[key] ?? null;

	const pickHandle = (key: K): EngineNodeHandle | null => {
		const handle = nodes[key] ?? null;
		if (handle?.isConnected()) return handle;
		const queried = queryElementsByIds([ids[key]])[0];
		return queried ? engineNodeHandleOf(queried, ids[key]) : handle;
	};

	const getTarget = (key: K): unknown => targets[key] ?? null;

	return {
		ids,
		set,
		clear,
		get,
		pick,
		getHandle,
		pickHandle,
		getTarget,
		scoped: () => {
			const bound: Array<[K, EngineNodeHandle]> = [];
			return {
				bind: (key) => (target: unknown) => {
					set(key, target);
					const handle = nodes[key];
					if (handle) bound.push([key, handle]);
				},
				dispose: () => {
					for (const [key, handle] of bound.splice(0)) {
						if (nodes[key] === handle) delete nodes[key];
					}
				}
			};
		}
	};
};
