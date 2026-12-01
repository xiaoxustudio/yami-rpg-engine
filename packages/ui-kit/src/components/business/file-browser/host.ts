/**
 * file-browser 家族的**宿主契约**与**能力适配层**。
 *
 * 迁移口径（2026-11 起，`YMFileNavPane` / `YMFileBodyPane` 的 text box 已按此收口）：
 *
 *   1. **元素只作 DOM**：不往元素上挂 `write/read/getFocus/fitContent/...`；
 *   2. **能力统一经旁表**：`setElementApi(el, api)` 登记，`getElementApi<T>(el)` 取；
 *   3. **工厂只返回元素**：`() => HTMLElement | null`（不是 `{root, api}` 对，也不是元素自带方法）；
 *   4. 宿主注入的对象（目录 / 文件系统 / 窗口 / GL / 剪贴板 …）在这里**有名字、有签名**，
 *      组件 props 不再用 `any` 把契约抹平。
 *
 * 本文件只放「类型 + 纯适配器」：没有 DOM 状态、不持有元素引用，因此任何时刻都能安全构造。
 * 组件的 `withDefaults(defineProps<…>())` 直接复用下面的 `*_DEFAULTS`，默认值与类型同源。
 */
import type { TextBoxApi } from '../../basic/YMTextBox/text-box-api';
import { getElementApi } from '../../../utils/element-apis';

/* =====================================================================================
 * 1. 文件模型（自 `YMFileBodyPane.vue` 内部声明提升；组件内仍以 FileBodyFile 等旧名别名引用）
 * ===================================================================================== */

/** 行元素上由 `file.getContext(node)` 交出的一次性上下文（现有用法：body 读 `element`） */
export interface FileNodeContext {
	element?: FileNodeItemApi;
}

/** 条目上挂的数据（现有用法：body 的图标/头像/裁剪/禁用位） */
export interface FileNodeData {
	portrait?: string;
	icon?: string;
	clip?: number[];
	enabled?: boolean;
}

export interface FileNodeMeta {
	guid: string;
	/** 宿主可能给 bigint 或 null（编辑器 `FileMeta` 就是三种都出现） */
	mtimeMs?: number | bigint | null;
	file?: FileNode;
}

export interface FileNodeStats {
	mtimeMs?: number | bigint | null;
	/** 编辑器在 bigint 模式下把 ino 交成 string/bigint */
	ino?: string | number | bigint;
}

/**
 * 目录条目：`FileItem` / `FolderItem` 两个宿主类的公共形状。
 *
 * 刻意**不带索引签名**：ui-kit 只读下列显式成员，宿主的类因此不必再声明
 * `[k: string]: unknown` 才能赋值（编辑器目录类、playground 替身都直接满足）。
 * 宿主自己的额外字段（如编辑器的 `subfolders`）留宿主的类型里，不进这份契约。
 */
export interface FileNode {
	path: string;
	name: string;
	/** 以下三项只有「文件」类条目必然给：编辑器的 `FolderItem` 就没有它们，调用点按缺省值处理 */
	basename?: string;
	extname?: string;
	type?: string;
	alias?: string;
	/** 子条目：只有目录类条目必然有（编辑器的文件类 `FileItem` 就没有） */
	children?: FileNode[];
	parent?: FileNode | null;
	/** 宿主自有数据载荷（编辑器里类型是 `unknown`）；ui-kit 只在图标处按 `FileNodeData` 收窄 */
	data?: unknown;
	meta?: FileNodeMeta | null;
	stats?: FileNodeStats | null;
	getContext(node: HTMLElement): FileNodeContext;
	/**
	 * 可选：宿主目录树的分支字段。编辑器用 `FolderItem.subfolders` 表达子目录，
	 * ui-kit 只在「搜索入口的根集合」这一处读它；没实现树模型的宿主可以不给。
	 */
	subfolders?: FileNode[];
}

/** 行元素（`elements[]` 簿记 + 行内 DOM 钩子）；现有用法见 body 的 `FileBodyItemApi` */
export interface FileNodeItemApi extends HTMLElement {
	rowKey?: string;
	file: FileNode;
	context?: FileNodeContext;
	changed?: boolean;
	nameBox?: HTMLElement;
	fileIcon?: FileNodeIconApi;
}

export interface FileNodeIconApi extends HTMLElement {
	isImageChanged?: () => boolean;
}

/**
 * 「相关文件」列表：ui-kit **只透传**（`findRelated` 拿到什么就原样交给 `openList`），
 * 形状由宿主定义（编辑器给的是 `ReferenceItem[]`），所以这里不承诺结构。
 */
export type FileRelatedList = unknown;

/**
 * 宿主注入的条目构造器（`props.fileClasses`）。
 *
 * 现有用法：`file instanceof FileItem`（只当 instanceof 的靶子）、`FolderItem?.bigint`
 * （交给 `fs.stat` 的 options）、`FileItem.addOversizeImagePaths?.(path)`。
 *
 * 构造签名刻意只声明「返回 unknown」：ui-kit 从不用 `new FileItem(...)` 造条目，实例形状由
 * `FileNode` 描述；若这里要求完整 `FileNode`，宿主/测试/playground 的轻量替身会全部对不上，
 * 而它们本来也不需要满足 ui-kit 的模型。
 */
export interface FileNodeClass {
	new (...args: never[]): unknown;
	/** 宿主把它直接交给 `fs.stat` 的第二参：布尔或 `{ bigint }` 两种形态都见过 */
	bigint?: boolean | { bigint?: boolean };
	addOversizeImagePaths?(path: string): void;
}

export interface FileClassesHost {
	FileItem: FileNodeClass;
	FolderItem: FileNodeClass;
}

/* =====================================================================================
 * 2. 宿主能力契约
 * ===================================================================================== */

/**
 * 目录模型（只读面）：nav / browser 的侧栏与地址栏只用这些。
 *
 * 现有用法（`YMFileNavPane` props）：`sortFiles` / `getFolder` / `update` / `assets` / `inoMap`。
 */
export interface DirectoryReadHost {
	/** 排序（宿主可原地改 `sorted` 标记） */
	sortFiles(dir: FileNode[]): void;
	/** 按路径取目录（找不到返回 null） */
	getFolder(path: string): FileNode | null;
	/** 刷新目录；返回是否发生变化（body 用它决定要不要重读，nav 不看返回值） */
	update(): Promise<boolean>;
	/** 当前项目根（宿主也可能写在浏览器根元素上，见 `FileBrowserApi.directory`） */
	assets: FileNode | null;
	/** inode → 条目 的索引（现有用法：browser 拖拽时判断目标是否同一份数据） */
	inoMap: Record<string, unknown>;
}

/**
 * 目录模型（nav 的树视图）：nav 只按「排序 / 取目录 / 刷新 / 根 / inoMap」使用宿主目录，
 * **不承诺条目形状** —— 它自己的 `FileItem` 是 `FileNode` 的只读子集（只有 name/path/
 * subfolders），拿到的 `getFolder` 结果也只是转手交给 `load()`。
 *
 * 因为参数位置是 `unknown[]` / 返回位置是 `unknown`，`DirectoryWriteHost` 可以直接赋给它
 * （方法参数按双变检查：宿主的 `sortFiles(FileNode[])` 能接收 nav 交来的视图数组）。
 */
export interface DirectoryNavHost {
	sortFiles(dir: unknown[]): void;
	getFolder(path: string): unknown;
	update(): Promise<boolean>;
	assets: unknown;
	inoMap: Record<string, unknown>;
}

/**
 * 目录模型（读写面）：body 的文件操作 / 拖拽落盘只用这些。
 *
 * 现有用法（`YMFileBodyPane` props）逐项对应；`searchFiles` / `rename` / `existsSync` / `existFiles`
 * 只有 browser 侧用到，在调用点上本来就是 `?.`，因此保持可选。
 */
export interface DirectoryWriteHost extends DirectoryReadHost {
	deleteFiles(files: FileNode[]): Promise<void>;
	moveFiles(path: string, dir: FileNode[]): Promise<void>;
	copyFiles(path: string, dir: FileNode[], prefix?: string): Promise<void>;
	saveFiles(files: FileNode[]): Promise<void>;
	readdir(paths: string[]): Promise<FileNode[]>;
	/** 可选：browser 的搜索入口（`DirectoryIntegrated.search` 一类宿主才有） */
	searchFiles?(
		filters: string[] | null,
		keyword: RegExp,
		items: FileNode[],
		out: FileNode[]
	): void;
	/** 可选：browser 拖拽后落盘改名 */
	rename?(from: string, to: string): Promise<unknown>;
	/** 可选：browser 拖拽前的同名判断 */
	existsSync?(path: string): boolean;
	/** 可选：browser 判断 `path` 是否已在 `dir` 里（同名冲突提示）；宿主可能异步查盘 */
	existFiles?(path: string, dir: FileNode[]): boolean | Promise<boolean>;
}

/**
 * 文件系统（body 全量）。现有用法：`YMFileBodyPane` 的 `fileSystemApi`。
 * 返回 `unknown` 而不是 `any`：这些 Promise 的解析值只被 `?.` 链式消费，不参与类型推理。
 */
export interface FileSystemHost {
	path(p: string): string;
	route(p: string): string;
	getPath(guid: string): string;
	getFileName(dir: string, name: string, ext?: string): { path: string; route: string };
	getImageResolution(p: string): Promise<{ width: number; height: number }>;
	showInExplorer(p: string): void;
	showOpenDialog(options: {
		defaultPath?: string;
		filters?: { name: string; extensions: string[] }[];
		properties?: string[];
	}): Promise<{ filePaths: string[] }>;
	showSaveDialog(options: { defaultPath?: string }): Promise<{ filePath?: string }>;
	mkdir(p: string, options?: { recursive?: boolean }): Promise<unknown>;
	copyFile(src: string, dst: string): Promise<unknown>;
	/** 第二参按现有用法收 `boolean | { bigint }` 两种（body 传 `FolderItem?.bigint`） */
	stat(p: string, options?: boolean | { bigint?: boolean }): Promise<FileNodeStats>;
	rename(oldPath: string, newPath: string): Promise<unknown>;
	existsSync(p: string): boolean;
	addOversizeImagePaths(p: string): void;
}

/** nav 只借三个方法（现有用法：改名落盘 / 路径拼接 / 存在性判断），按最小面收。 */
export type FileSystemLiteHost = Pick<FileSystemHost, 'path' | 'rename' | 'existsSync'>;

/** 路径工具（现有用法：body 需要完整一份，nav 只需要 `dirname`） */
export interface PathHost {
	dirname(p: string): string;
	normalize(p: string): string;
	slash(p: string): string;
	extname(p: string): string;
	basename(p: string, ext?: string): string;
	resolve(...paths: string[]): string;
}

export type PathLiteHost = Pick<PathHost, 'dirname'>;

/** 本地化适配（现有用法：body 的 `localize.createGetter(prefix)(sub)`） */
export interface LocalizeHost {
	createGetter(key: string): (key: string) => string;
}

/** 数据清单（现有用法：body 读 `dataApi.manifest.guidMap`） */
export interface DataHost {
	manifest: { guidMap: Record<string, FileNodeMeta> };
}

/** 窗口弹窗（现有用法：body 的删除确认 / 取顶层窗口 id） */
export interface WindowHost {
	confirm(options: { message: string }, items: { label: string; click?: () => void }[]): void;
	getTopWindow(): { id?: string } | null;
}

/** WebGL 能力（现有用法：body 限制超大贴图的缩略图尺寸） */
export interface GlHost {
	maxTexSize: number;
}

/** 剪贴板（现有用法：body 的复制/剪切，`read` 为空表示无内容） */
export interface ClipboardHost {
	write(type: string, data: unknown): void;
	read(type: string): { cut?: boolean; guids?: string[] } | null;
}

/** 引用关系（现有用法：body 把 `findRelated` 的结果原样转给 `openList`，不读内容） */
export interface ReferenceHost {
	findRelated(guid: string): FileRelatedList;
	openList(list: FileRelatedList): void;
	openRelated(guid: string): void;
}

/** 编辑器宿主配置（现有用法：body 读导入/导出对话框 id） */
export interface EditorHost {
	config: { dialogs: { import?: string; export?: string } };
}

/* =====================================================================================
 * 3. 元素能力适配：工厂 → 元素 → 旁表 API
 * ===================================================================================== */

/** 元素工厂：只交回 DOM（现有用法：`createTextBoxElement().root`、editor 的 `textBoxFactory`） */
export type TextBoxFactory = () => HTMLElement | null;

/** 文本框默认最大长度（现有用法：nav / body 都写死 64） */
export const DEFAULT_TEXT_BOX_MAX_LENGTH = 64;

/**
 * 文本框宿主适配器。
 *
 * 它把「工厂 + 旁表」这两件事收成一个对象：
 *   - `create()`：调工厂拿到元素，立即从旁表取 `TextBoxApi` 并 `setMaxLength`（能力已就绪）；
 *   - `api(el)`：按元素取能力，**懒解析**——元素被移动/重插都不影响，旁表是 WeakMap。
 *
 * 生命周期：工厂每次调用产出一个**新元素**（是一次性输入框），宿主不缓存元素；
 * 元素从 DOM 移除后由 WeakMap 自动回收，没有 dispose 步骤。
 */
export interface TextBoxHost {
	create(): HTMLElement | null;
	api(el: HTMLElement | null): TextBoxApi | null;
}

export function createTextBoxHost(
	factory?: TextBoxFactory,
	options: { maxLength?: number } = {}
): TextBoxHost {
	const maxLength = options.maxLength ?? DEFAULT_TEXT_BOX_MAX_LENGTH;
	const api = (el: HTMLElement | null): TextBoxApi | null => getElementApi<TextBoxApi>(el);
	return {
		create() {
			const el = factory?.() ?? null;
			if (!el) return null;
			api(el)?.setMaxLength(maxLength);
			return el;
		},
		api
	};
}

/**
 * 图标裁剪钩子（现有用法：`props.setIconClip?.(icon, path, cx, cy, cw, ch)`）。
 * 宿主没接就返回 no-op，调用点不必再写 `?.`。
 */
export type IconClipHost = (
	icon: HTMLElement,
	path: string,
	cx: number,
	cy: number,
	cw: number,
	ch: number
) => void;

export function createIconClipHost(apply?: IconClipHost): IconClipHost {
	return apply ?? (() => {});
}

/* =====================================================================================
 * 4. 默认实现：组件的 withDefaults 直接复用，避免每个组件手写一份 no-op
 * ===================================================================================== */

export const DIRECTORY_READ_DEFAULTS: DirectoryReadHost = {
	sortFiles: () => {},
	getFolder: () => null,
	update: () => Promise.resolve(false),
	assets: null,
	inoMap: {}
};

export const DIRECTORY_WRITE_DEFAULTS: DirectoryWriteHost = {
	...DIRECTORY_READ_DEFAULTS,
	deleteFiles: () => Promise.resolve(),
	moveFiles: () => Promise.resolve(),
	copyFiles: () => Promise.resolve(),
	saveFiles: () => Promise.resolve(),
	readdir: () => Promise.resolve([])
};

export const FILE_SYSTEM_DEFAULTS: FileSystemHost = {
	path: (p) => p,
	route: (p) => p,
	getPath: (p) => p,
	getFileName: (dir, name, ext = '') => ({
		path: `${dir}/${name}${ext}`,
		route: `${dir}/${name}${ext}`
	}),
	getImageResolution: () => Promise.resolve({ width: 0, height: 0 }),
	showInExplorer: () => {},
	showOpenDialog: () => Promise.resolve({ filePaths: [] }),
	showSaveDialog: () => Promise.resolve({}),
	mkdir: () => Promise.resolve(),
	copyFile: () => Promise.resolve(),
	stat: () => Promise.resolve({}),
	rename: () => Promise.resolve(),
	existsSync: () => false,
	addOversizeImagePaths: () => {}
};

export const FILE_SYSTEM_LITE_DEFAULTS: FileSystemLiteHost = {
	path: (p) => p,
	rename: () => Promise.resolve(),
	existsSync: () => false
};

export const PATH_DEFAULTS: PathHost = {
	dirname: () => '',
	normalize: (p) => p,
	slash: (p) => p,
	extname: () => '',
	basename: (p) => p,
	resolve: (...paths) => paths.join('/')
};

export const PATH_LITE_DEFAULTS: PathLiteHost = { dirname: () => '' };

export const LOCALIZE_DEFAULTS: LocalizeHost = { createGetter: () => () => '' };

export const DATA_DEFAULTS: DataHost = { manifest: { guidMap: {} } };

export const WINDOW_DEFAULTS: WindowHost = {
	confirm: () => {},
	getTopWindow: () => null
};

export const GL_DEFAULTS: GlHost = { maxTexSize: 0 };

export const CLIPBOARD_DEFAULTS: ClipboardHost = {
	write: () => {},
	read: () => null
};

export const REFERENCE_DEFAULTS: ReferenceHost = {
	findRelated: () => null,
	openList: () => {},
	openRelated: () => {}
};

export const EDITOR_DEFAULTS: EditorHost = { config: { dialogs: {} } };
