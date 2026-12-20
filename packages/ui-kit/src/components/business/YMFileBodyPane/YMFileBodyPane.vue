<template>
	<div
		class="file-body-pane"
		ref="el"
		:data-v-ref="''"
		@scroll="scrollResize"
		@keydown="keydown"
		@pointerdown="pointerdown"
		@pointerup="pointerup"
		@wheel.passive="wheel"
	>
		<div class="file-body-content" ref="contentEl" tabindex="0" :data-v-ref="''">
			<div
				v-for="row in visibleRows"
				:key="row.key"
				:ref="(el) => bindRowElement(row, el)"
				class="file-body-item"
				:class="{ 'file-item': !row.isFolder, selected: row.selected }"
				:style="row.style"
			>
				<span :ref="(target) => bindIcon(row, target)" class="file-body-icon" />
				<span v-show="renaming?.index !== row.index" class="file-body-name">{{
					row.name
				}}</span>
				<div v-if="renaming?.index === row.index" class="file-body-text-box">
					<input
						:ref="bindRenameInput"
						class="file-body-text-box-input"
						:value="renaming.value"
						maxlength="64"
						@input="onRenameInput"
						@keydown="onRenameKeydown"
						@beforeinput="onRenameBeforeInput"
						@select.stop
						@blur="onRenameBlur"
					/>
				</div>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import {
	nextTick,
	ref,
	shallowRef,
	computed,
	onMounted,
	onBeforeUnmount,
	type ComponentPublicInstance
} from 'vue';
import {
	addClass,
	hasClass,
	hasScrollBar,
	isInContent,
	rect,
	removeClass,
	attachDoubleclick,
	focusWithOptions
} from '@ui-kit/utils/dom';
import { useEventListener } from '@ui-kit/composables/useEventListener';
import type {
	ClipboardHost,
	DataHost,
	DirectoryWriteHost,
	EditorHost,
	FileClassesHost,
	FileNode,
	FileNodeData,
	FileNodeIconApi,
	FileNodeItemApi,
	FileNodeStats,
	FileSystemHost,
	GlHost,
	IconClipHost,
	LocalizeHost,
	PathHost,
	ReferenceHost,
	WindowHost
} from '@ui-kit/components/business/file-browser/host';
import {
	CLIPBOARD_DEFAULTS,
	createIconClipHost,
	DATA_DEFAULTS,
	DIRECTORY_WRITE_DEFAULTS,
	EDITOR_DEFAULTS,
	FILE_SYSTEM_DEFAULTS,
	GL_DEFAULTS,
	LOCALIZE_DEFAULTS,
	PATH_DEFAULTS,
	REFERENCE_DEFAULTS,
	WINDOW_DEFAULTS
} from '@ui-kit/components/business/file-browser/host';
import { createFileBodyCore, type GridMetrics } from './file-body-core';
import {
	buildFileBodyWindowRows,
	cloneRowModel,
	computeViewMetrics,
	FILE_GRID_GAP,
	FILE_GRID_PADDING,
	flattenFolderChildren,
	VIEW_MODE_BY_INDEX,
	type FileBodyRowDescriptor,
	type FileBodyRowModel,
	type FileBodyViewMode
} from './file-body-render';

const core = createFileBodyCore();

type FileBodyEvent = Event & {
	value?: unknown;
	raw?: PointerEvent;
	clientX?: number;
	clientY?: number;
};

/**
 * 外层 `YMFileBrowser` 交下来的显式句柄表（nav/head/body 都是组件实例）。
 *
 * nav 的选中项只能经 `getSelections()` 取；head 只借视图滑块写索引，DOM 需求走 `head.view`。
 */
interface FileBrowserLinks {
	browser: {
		// pane 只做透传：句柄表给的是「未知条目」列表，具体条目类型由 fileClasses 决定
		filters?: unknown[] | null;
		display?: string;
		searchResults?: unknown[];
		backToParentFolder?(): boolean;
		getFilePaths?(files: FileNode[]): { absolutePaths: string[] };
	};
	// `null` = 外层句柄表还没填（`onMounted` 的 `nextTick` 才拿到模板 ref），使用处一律 `?.`
	nav: {
		getSelections?(): unknown[];
		load?(folder: FileNode): void;
		scrollToSelection?(mode: string): void;
	} | null;
	body?: unknown;
	head?: { view?: { write?(index: number): void } } | null;
}

/**
 * body 的根元素只需要 **DOM 语义**（滚动、测量、派发原生事件、`file.getContext(node)`）。
 * 能力与状态一律走 `defineExpose`，元素上不再挂方法/`selections`/`links`。
 */
type FileBodyPaneApi = HTMLElement;

/** 内容元素上的元素数据（`count` 仍在 DATA_FIELDS 内） */
let contentCount = -1;

/** 行元素上的元素数据（`changed` 仍在 DATA_FIELDS 内） */

interface Props {
	links: FileBrowserLinks;
	dataApi?: DataHost;
	windowApi?: WindowHost;
	glApi?: GlHost;
	menuState?: () => string;
	clipboardApi?: ClipboardHost;
	referenceApi?: ReferenceHost;
	localize?: LocalizeHost;
	editorApi?: EditorHost;
	directoryApi?: DirectoryWriteHost;
	fileSystemApi?: FileSystemHost;
	pathUtil?: PathHost;
	/** 条目构造器：`instanceof` / `stat.bigint` / `addOversizeImagePaths` 都依赖它，不传则组件不可用 */
	fileClasses: FileClassesHost;
	setIconClip?: IconClipHost;
}

const props = withDefaults(defineProps<Props>(), {
	dataApi: () => DATA_DEFAULTS,
	windowApi: () => WINDOW_DEFAULTS,
	glApi: () => GL_DEFAULTS,
	menuState: () => '',
	clipboardApi: () => CLIPBOARD_DEFAULTS,
	referenceApi: () => REFERENCE_DEFAULTS,
	localize: () => LOCALIZE_DEFAULTS,
	editorApi: () => EDITOR_DEFAULTS,
	directoryApi: () => DIRECTORY_WRITE_DEFAULTS,
	fileSystemApi: () => FILE_SYSTEM_DEFAULTS,
	pathUtil: () => PATH_DEFAULTS,
	setIconClip: () => {}
});

/** 图标裁剪：宿主没接就是 no-op，调用点不再写 `?.` */
const iconClip = createIconClipHost(props.setIconClip);

const FileItem = props.fileClasses.FileItem;
const FolderItem = props.fileClasses.FolderItem;
const Directory = props.directoryApi;
const File = props.fileSystemApi;
const FSP = props.fileSystemApi;
const Path = props.pathUtil;
const Data = props.dataApi;
const Window = props.windowApi;
const GL = props.glApi;
const Menu = props.menuState;
const Clipboard = props.clipboardApi;
const Reference = props.referenceApi;
const Local = props.localize;
const Editor = props.editorApi;

const encodeURL = (string: string): string => {
	const regexp = /([()])/g;
	return `url(${encodeURI(string).replace(regexp, '\\$1')})`;
};

const el = ref<HTMLElement>();
const contentEl = ref<HTMLElement>();

let viewIndex: number | null = null;
let viewMode: string | null = null;
let timerCallback: () => void = () => {};
const timer: {
	target: HTMLElement | null;
	running: boolean;
	elapsed: number;
	timeoutId: ReturnType<typeof setTimeout> | null;
	add(): void;
	remove(): void;
} = {
	target: null,
	running: false,
	elapsed: 0,
	timeoutId: null as ReturnType<typeof setTimeout> | null,
	add(): void {
		this.timeoutId = setTimeout(() => {
			this.timeoutId = null;
			this.elapsed = 500;
			timerCallback();
		}, 500);
	},
	remove(): void {
		if (this.timeoutId !== null) {
			clearTimeout(this.timeoutId);
			this.timeoutId = null;
		}
	}
};

let elements: (FileNodeItemApi | undefined)[] & {
	count: number;
	start: number;
	end: number;
	cpl: number;
};
const gridMetrics = {
	normalCountPerLine: 0,
	scrollCountPerLine: 0,
	scrollCount: 0,
	itemSize: 0,
	itemWidth: 0,
	visibleLines: 0
};
let gridCpl = -1;
const gridRange = new Uint32Array(2);
const gridCountPerLine = (): number =>
	elements.count < gridMetrics.scrollCount
		? gridMetrics.normalCountPerLine
		: gridMetrics.scrollCountPerLine;
let activeFile: FileNode | null = null;
let flatFiles: FileNode[] = [];
let selections: FileNode[] = [];
let pressing: ((event: PointerEvent) => void) | null = null;
let openEventEnabled = false;
let selectEventEnabled = false;
let unselectEventEnabled = false;
let popupEventEnabled = false;
const renaming = ref<{ index: number; value: string } | null>(null);
const renameInput = ref<HTMLInputElement | null>(null);
let resizeObserver: ResizeObserver | null = null;

const altHintActive = ref(false);

let pendingPress: { element: HTMLElement | null; commit: () => void } | null = null;

const pressingActive = ref(false);

const onPendingPointerup = (event: Event): void => {
	if (pressing !== onPendingPointerup) return;
	pressing = null;
	pressingActive.value = false;
	const intent = pendingPress;
	pendingPress = null;
	if (!intent) return;
	if (intent.element && !intent.element.contains((event as PointerEvent).target as Node)) return;
	intent.commit();
};

useEventListener(window, 'pointerup', onPendingPointerup, { enabled: pressingActive });

function setViewIndex(idx: number): void {
	idx = core.clamp(idx, 0, 4);
	if (viewIndex !== idx) {
		const { head } = props.links;
		viewIndex = idx;
		head?.view?.write?.(idx);
		updateViewMode();
	}
}

function updateViewMode(): void {
	let mode: string | null = null;
	switch (viewIndex) {
		case 0:
			mode = 'list';
			break;
		case 1:
			mode = 'small';
			break;
		case 2:
			mode = 'medium';
			break;
		case 3:
			mode = 'large';
			break;
		case 4:
			mode = 'huge';
			break;
	}
	if (viewMode !== mode) {
		const node = el.value as FileBodyPaneApi;
		if (mode === 'list') addClass(node, 'horizontal');
		else removeClass(node, 'horizontal');
		const content = contentEl.value as HTMLElement;
		removeClass(content, viewMode!);
		addClass(content, mode!);
		resetContentStyle();
		viewMode = mode;
		computeGridProperties();
		resize();
		updateContentOffset();
	}
}

function getFiles(): FileNode[] {
	const { browser, nav } = props.links;
	return flattenFolderChildren(
		(nav?.getSelections?.() ?? []) as FileNode[],
		(browser.filters ?? null) as string[] | null,
		(item) => item instanceof FolderItem,
		(item) => item.type ?? ''
	);
}

function updateFiles(): void {
	const els = elements;
	els.start = -1;
	els.count = 0;

	const { browser } = props.links;
	switch (browser.display) {
		case 'normal':
			createFlatItems(getFiles());
			break;
		case 'search':
			createFlatItems((browser.searchResults ?? []) as FileNode[]);
			break;
	}

	clearElements(els.count);
	resize();
}

export type { FileBodyRowDescriptor, FileBodyRowModel } from './file-body-render';

const rowModel = shallowRef<FileBodyRowModel>({
	start: 0,
	end: 0,
	countPerLine: 0,
	viewMode: 'list',
	keys: [],
	rows: []
});

const visibleRows = computed<FileBodyRowDescriptor[]>(() => rowModel.value.rows);

/**
 * `:ref` 回写桥。模板渲染出行元素后，把它登记进 api 的簿记
 * （`elements[]` 与 `file.context.element`），并沿用既有 `updateOnResize`
 * 生成图标、名称与拖拽属性——这三块的实现没有改动。
 */
const iconRows = new WeakMap<HTMLElement, FileNode>();

function bindIcon(row: FileBodyRowDescriptor, target: unknown): void {
	if (!(target instanceof HTMLElement)) return;
	const file = flatFiles[row.index];
	if (!file) return;
	if (iconRows.get(target) === file) return;
	iconRows.set(target, file);
	applyIcon(file, target);
}

function bindRowElement(
	row: FileBodyRowDescriptor,
	target: Element | ComponentPublicInstance | null
): void {
	if (!(target instanceof HTMLElement)) return;
	const node = target as FileNodeItemApi;
	const file = flatFiles[row.index];
	if (file === undefined) return;
	const pane = el.value as FileBodyPaneApi;
	const context = file.getContext(pane);
	node.rowKey = row.key;
	node.file = file;
	node.context = context;
	context.element = node;
	elements[row.index] = node;
	const icon = node.querySelector('.file-body-icon');
	if (icon instanceof HTMLElement) node.fileIcon = icon;
	if (file instanceof FileItem) updateFileElement(node);
	else if (file instanceof FolderItem) updateFolderElement(node);
}

/**
 * 重建可见行描述（模板的渲染数据源）。
 * **每次 `resize()` 都调用**（不再只在窗口变化时）——文件名、选中态等数据可能已变，
 * 而改名走"模型 → 模板"，没有 `updateFileElement` 直接写 DOM 的兜底。
 */
function rebuildRowDescriptors(start: number, end: number, cpl: number): void {
	const rows = buildFileBodyWindowRows({
		files: flatFiles,
		start,
		end,
		viewMode: viewMode as FileBodyViewMode,
		countPerLine: gridCountPerLine(),
		itemWidth: gridMetrics.itemWidth,
		itemSize: gridMetrics.itemSize,
		nameOf: (file) =>
			file instanceof FileItem ? ((file as { basename?: string }).basename ?? '') : file.name,
		isFolderOf: (file) => !(file instanceof FileItem),
		isSelected: (file) => selections.includes(file)
	});
	rowModel.value = {
		start,
		end,
		countPerLine: cpl,
		viewMode: viewMode ?? 'list',
		keys: rows.map((row) => row.key),
		rows
	};
}

function resize(): void {
	const node = el.value as FileBodyPaneApi;
	const ch = node.clientHeight;
	const els = elements;
	if (ch === 0) return;
	const [start, end] = computeStartAndEnd();
	updateContentSize();
	const cpl = gridCountPerLine();
	if (els.start !== start || els.end !== end || els.cpl !== cpl) {
		els.start = start;
		els.end = end;
		els.cpl = cpl;
		updateContentOffset();
	}
	rebuildRowDescriptors(start, end, cpl);
}

/** 读取可见行模型（只读副本，避免调用方改到内部状态） */
function getRowModel(): FileBodyRowModel {
	return cloneRowModel(rowModel.value);
}

function getGridMetrics(): { countPerLine: number; visibleLines: number; itemSize: number } {
	return {
		countPerLine: gridCountPerLine(),
		visibleLines: gridMetrics.visibleLines,
		itemSize: gridMetrics.itemSize
	};
}

function getVisibleRange(): number[] {
	return Array.from(gridRange);
}

/** 只刷新行描述里的选中态。 */
function isRowSelected(file: FileNode): boolean {
	return selections.includes(file) || activeFile === file;
}

function refreshRowSelection(): void {
	const rows = rowModel.value.rows;
	if (rows.length === 0) return;
	const next: FileBodyRowDescriptor[] = [];
	for (const row of rows) {
		const file = flatFiles[row.index];
		next.push(file === undefined ? row : { ...row, selected: isRowSelected(file) });
	}
	rowModel.value = { ...rowModel.value, rows: next };
}

function applyGridMetrics(metrics: GridMetrics): void {
	gridMetrics.itemSize = metrics.itemSize;
	gridMetrics.itemWidth = metrics.itemWidth;
	gridMetrics.visibleLines = metrics.visibleLines;
	gridMetrics.normalCountPerLine = metrics.normalCountPerLine;
	gridMetrics.scrollCountPerLine = metrics.scrollCountPerLine;
	gridMetrics.scrollCount = metrics.scrollCount;
}

function computeGridProperties(): void {
	const node = el.value as FileBodyPaneApi;
	const nodeRect = rect(node);
	if (nodeRect.width <= 0) return;
	contentCount = -1;
	elements.start = -1;
	elements.end = -1;
	if (!VIEW_MODE_BY_INDEX.includes(viewMode as FileBodyViewMode)) return;
	applyGridMetrics(
		computeViewMetrics(viewMode as FileBodyViewMode, core, {
			width: nodeRect.width,
			height: nodeRect.height
		})
	);
}

function computeStartAndEnd(): Uint32Array {
	const node = el.value as FileBodyPaneApi;
	const count = elements.count;
	const scroll =
		viewMode === 'list' ? Math.max(node.scrollLeft - 4, 0) : Math.max(node.scrollTop - 4, 0);
	const { start, end } = core.computeVisibleRange(
		scroll,
		count,
		gridCountPerLine(),
		gridMetrics.itemSize,
		gridMetrics.visibleLines
	);
	gridRange[0] = start;
	gridRange[1] = end;
	return gridRange;
}

function updateContentSize(): void {
	const node = el.value as FileBodyPaneApi;
	const content = contentEl.value as HTMLElement;
	const count = elements.count;
	const cpl = gridCountPerLine();
	if (node.clientHeight !== 0 && (contentCount !== count || gridCpl !== cpl)) {
		contentCount = count;
		gridCpl = cpl;
		const { style } = content;
		const lines = Math.ceil(count / gridCountPerLine());
		const length =
			Math.max(lines * gridMetrics.itemSize - FILE_GRID_GAP, 0) + FILE_GRID_PADDING * 2;
		if (viewMode === 'list') {
			style.width = `${length}px`;
		} else {
			style.height = `${length}px`;
		}
	}
}

function updateContentOffset(): void {
	const content = contentEl.value as HTMLElement;
	const { style } = content;
	style.paddingLeft = '';
	style.paddingTop = '';
}
function resetContentStyle(): void {
	const content = contentEl.value as HTMLElement;
	contentCount = -1;
	gridCpl = -1;
	const { style } = content;
	switch (viewMode) {
		case 'list':
			style.width = '';
			style.paddingLeft = '';
			break;
		default:
			style.height = '';
			style.paddingTop = '';
			break;
	}
}

/**
 * `createFlatItems` 只记录数据（排序后的文件列表 + 行数）；
 * 行元素由模板 `v-for` 渲染，经 `bindRowElement` 回写进 `elements[]`。
 */
function createFlatItems(dir: FileNode[]): void {
	Directory?.sortFiles(dir);
	flatFiles = dir;
	elements.count = dir.length;
}

function updateFolderElement(element: FileNodeItemApi): void {
	const nameBox =
		element.nameBox ?? (element.querySelector('.file-body-name') as HTMLElement | null);
	if (!element.nameBox && nameBox) element.nameBox = nameBox;
	const icon =
		element.fileIcon ?? (element.querySelector('.file-body-icon') as HTMLElement | null);
	if (!element.fileIcon && icon) element.fileIcon = icon;
	element.draggable = true;
}

function updateFileElement(element: FileNodeItemApi): void {
	const { file } = element;
	const nameBox =
		element.nameBox ?? (element.querySelector('.file-body-name') as HTMLElement | null);
	if (!element.nameBox && nameBox) element.nameBox = nameBox;
	const icon =
		element.fileIcon ?? (element.querySelector('.file-body-icon') as HTMLElement | null);
	if (icon) {
		element.fileIcon = icon;
		if (iconRows.get(icon) !== file) {
			iconRows.set(icon, file);
			applyIcon(file, icon);
		}
	}
	element.draggable = true;
	if (element.fileIcon?.isImageChanged?.()) {
		applyIcon(file, element.fileIcon);
	}
}

function applyIcon(file: FileNode, icon: HTMLElement): void {
	icon.className = 'file-body-icon';
	icon.textContent = '';
	icon.removeAttribute('style');
	if (file instanceof FolderItem) {
		addClass(icon, 'icon-folder');
		return;
	}
	switch (file.type) {
		case 'actor': {
			// `data` 是宿主自有载荷（`unknown`），图标读取处按 ui-kit 认识的形状收窄
			const data = file.data as FileNodeData | undefined;
			if (!data?.portrait) {
				addClass(icon, 'icon-file-actor');
				break;
			}
			const meta = Data.manifest.guidMap[data.portrait];
			const [cx, cy, cw, ch] = data.clip!;
			if (!meta || cw * ch === 0) break;
			const version = meta.mtimeMs;
			const path = `${File?.getPath(data.portrait)}?ver=${version}`;
			(icon as FileNodeIconApi).isImageChanged = () => version !== meta.mtimeMs;
			iconClip(icon, path, cx, cy, cw, ch);
			break;
		}
		case 'skill':
		case 'item':
		case 'equipment':
		case 'state': {
			const data = file.data as FileNodeData | undefined;
			if (!data?.icon) {
				addClass(icon, 'icon-file-cube');
				break;
			}
			const meta = Data.manifest.guidMap[data.icon];
			const [cx, cy, cw, ch] = data.clip!;
			if (!meta || cw * ch === 0) break;
			const version = meta.mtimeMs;
			const path = `${File?.getPath(data.icon)}?ver=${version}`;
			(icon as FileNodeIconApi).isImageChanged = () => version !== meta.mtimeMs;
			iconClip(icon, path, cx, cy, cw, ch);
			break;
		}
		case 'trigger':
			addClass(icon, 'icon-file-trigger');
			break;
		case 'event':
			addClass(icon, 'icon-file-event');
			icon.textContent = 'EV';
			if (!(file.data as FileNodeData | undefined)?.enabled) {
				addClass(icon, 'disabled');
			}
			break;
		case 'scene':
			addClass(icon, 'icon-file-scene');
			break;
		case 'tileset':
			addClass(icon, 'icon-file-tileset');
			break;
		case 'ui':
			addClass(icon, 'icon-file-ui');
			break;
		case 'animation':
			addClass(icon, 'icon-file-animation');
			break;
		case 'particle':
			addClass(icon, 'icon-file-particle');
			break;
		case 'image': {
			const version = file.stats!.mtimeMs;
			const path = `${file.path}?ver=${version}`;
			icon.style.backgroundImage = encodeURL(File?.route(path) ?? path);
			File?.getImageResolution(path).then(
				({ width, height }: { width: number; height: number }) => {
					if (width <= 128 && height <= 128) {
						icon.style.imageRendering = 'pixelated';
					}
					if (Math.max(width, height) > GL.maxTexSize) {
						FileItem.addOversizeImagePaths?.(file.path);
					}
				}
			);
			break;
		}
		case 'audio':
			addClass(icon, 'icon-file-event');
			addClass(icon, 'icon-file-audio');
			icon.textContent = '\uf028';
			break;
		case 'video':
			addClass(icon, 'icon-file-event');
			addClass(icon, 'icon-file-video');
			icon.textContent = '\uf008';
			break;
		case 'font':
			addClass(icon, 'icon-file-font');
			break;
		case 'script':
			addClass(icon, 'icon-file-event');
			addClass(icon, 'icon-file-script');
			switch (file.extname ?? '') {
				case '.js':
					icon.textContent = 'JS';
					break;
				case '.ts':
					icon.textContent = 'TS';
					break;
			}
			break;
		default:
			addClass(icon, 'icon-file-other');
			icon.textContent = (file.extname ?? '').slice(1);
			break;
	}
}

/**
 * 按下文件行时的「激活」入口。
 *
 * 选择器窗口要的是「单击行 = 选中」而不是「按下待定」，以前靠往 body 元素上赋值
 * `activateFile` 覆写；元素不再挂可写方法，改成显式句柄 `setActivateFile()`。
 */
let activateOverride: ((file: FileNode) => void) | null = null;

function setActivateFile(fn: ((file: FileNode) => void) | null): void {
	activateOverride = fn;
}

function activateCurrentFile(file: FileNode): void {
	if (activateOverride) {
		activateOverride(file);
		return;
	}
	activateFile(file);
}

function activateFile(file: FileNode): void {
	if (file instanceof FolderItem) {
		return select(file);
	}
	activeFile = file;
	refreshRowSelection();
	pendingPress = { element: null, commit: () => selectActiveFile() };
	pressing = onPendingPointerup;
	pressingActive.value = true;
}

function selectActiveFile(): void {
	if (activeFile instanceof FileItem) {
		if (!selections.includes(activeFile!)) {
			select(activeFile!);
		}
		activeFile = null;
	}
}

/**
 * 取消激活文件：撤掉按下的临时高亮并恢复选中项的高亮。
 */
function deactivateFile(): void {
	if (activeFile instanceof FileItem) {
		activeFile = null;
		refreshRowSelection();
	}
}

function select(...files: FileNode[]): void {
	const node = el.value as FileBodyPaneApi;
	unselect();
	selections = files;
	refreshRowSelection();
	if (selectEventEnabled) {
		const select = new Event('select') as FileBodyEvent;
		select.value = files;
		node.dispatchEvent(select);
	}
}

/**
 * 全选读**数据**（`flatFiles`）而不是元素槽位。
 */
function selectAll(): void {
	const files = flatFiles.slice();
	select(...files);
}

function unselect(): void {
	const node = el.value as FileBodyPaneApi;
	const files = selections;
	if (files.length !== 0) {
		renameInput.value?.blur();
		selections = [];
		refreshRowSelection();
		if (unselectEventEnabled) {
			const unselect = new Event('unselect') as FileBodyEvent;
			unselect.value = files;
			node.dispatchEvent(unselect);
		}
	}
}

function selectByPath(path: string): void {
	for (const file of flatFiles) {
		if (file.path === path) {
			return select(file);
		}
	}
	unselect();
}

function selectDefault(): void {
	if (flatFiles.length !== 0) {
		select(flatFiles[0]);
	}
}

function selectRelativeInGridMode(direction: 'prev' | 'next' | 'prev-line' | 'next-line'): void {
	const count = flatFiles.length;
	if (count > 0) {
		let start = Infinity;
		let end = -Infinity;
		const { selections: sels } = { selections };
		for (const file of sels) {
			const idx = flatFiles.indexOf(file);
			if (idx !== -1) {
				start = Math.min(start, idx);
				end = Math.max(end, idx);
			}
		}
		const index = core.computeNavigationIndex(
			direction,
			count,
			gridCountPerLine(),
			start !== Infinity,
			start,
			end
		);
		const file = flatFiles[index];
		if (file === undefined) return;
		if (!(sels.length === 1 && sels[0] === file)) {
			select(file);
		}
		scrollToSelectionInGridMode();
	}
}

function scrollToSelectionInGridMode(mode: string = 'active'): void {
	const node = el.value as FileBodyPaneApi;
	const { selections: sels } = { selections };
	if (sels.length === 1 && hasScrollBar(node)) {
		const selection = sels[0];
		const els = elements;
		const count = els.count;
		for (let i = 0; i < count; i++) {
			if (els[i]!.file === selection) {
				const size = gridMetrics.itemSize;
				const apl = gridCountPerLine();
				const pos = Math.floor(i / apl) * size;
				const PADDING = 4;
				const GAP = 2;
				let property: 'scrollLeft' | 'scrollTop';
				let clientSize: number;
				switch (viewMode) {
					case 'list':
						property = 'scrollLeft';
						clientSize = node.clientWidth;
						break;
					default:
						property = 'scrollTop';
						clientSize = node.clientHeight;
						break;
				}
				let scroll = node[property];
				switch (mode) {
					case 'active':
						scroll = core.clamp(
							scroll,
							pos + size + PADDING * 2 - GAP - clientSize,
							pos
						);
						break;
					default:
						return;
				}
				if (node[property] !== scroll) {
					node[property] = scroll;
				}
				break;
			}
		}
	}
}

function getDirName(): string {
	let dirname = '';
	const files = selections;
	switch (files.length) {
		case 0: {
			const { nav } = props.links;
			const folders = (nav?.getSelections?.() ?? []) as FileNode[];
			if (folders.length === 1) {
				dirname = folders[0].path;
			}
			break;
		}
		case 1: {
			const file = files[0];
			dirname = file.path;
			if (file instanceof FileItem) {
				dirname = Path?.dirname(dirname) ?? '';
			}
			break;
		}
	}
	return dirname;
}

function createFolder(): void {
	const dirname = getDirName();
	if (dirname) {
		const { path, route } = File?.getFileName(dirname, 'New Folder') ?? { path: '', route: '' };
		FSP?.mkdir(route, { recursive: true })
			.then(() => Directory?.update())
			.then((changed: boolean) => {
				if (changed) {
					const folder = Directory?.getFolder(path);
					if (folder?.path === path) {
						props.links.nav?.load?.(folder.parent!);
						select(folder);
						rename(folder);
					}
				}
			});
	}
}

function showInExplorer(): void {
	const node = el.value as FileBodyPaneApi;
	let length = 0;
	const els = elements;
	for (const file of selections) {
		const { element } = file.getContext(node);
		if (els.includes(element!)) {
			File?.showInExplorer(File?.path(file.path) ?? file.path);
			if (++length === 10) break;
		}
	}
}

function openFileLocation(file: FileNode): void {
	if (file) {
		const folder = Directory?.getFolder(file.path);
		if (folder instanceof FolderItem) {
			const { nav } = props.links;
			nav?.load?.(folder!);
			nav?.scrollToSelection?.('middle');
		}
	}
}

function openFile(file: FileNode): void {
	const node = el.value as FileBodyPaneApi;
	if (file instanceof FolderItem) {
		const { nav } = props.links;
		nav?.load?.(file);
		nav?.scrollToSelection?.('middle');
	}
	if ((file instanceof FileItem || file?.meta?.guid) && openEventEnabled) {
		const open = new Event('open') as FileBodyEvent;
		open.value = file;
		node.dispatchEvent(open);
	}
}

function copyFiles(cut: boolean = false): void {
	const guids: string[] = [];
	for (const file of selections) {
		if (file instanceof FolderItem) return;
		if (file instanceof FileItem) {
			guids.push(file.meta!.guid);
		}
	}
	if (guids.length !== 0) {
		Clipboard?.write('yami.files', { cut, guids });
	}
}

function pasteFiles(targetPath?: string): void {
	const { browser, nav } = props.links;
	const folders = (nav?.getSelections?.() ?? []) as FileNode[];
	if (!targetPath && folders.length === 1) {
		targetPath = folders[0].path;
	}
	if (!targetPath) return;
	const copy = Clipboard?.read('yami.files');
	if (copy) {
		const files: FileNode[] = [];
		for (const guid of copy.guids!) {
			const meta = Data.manifest.guidMap[guid];
			if (meta) files.push(meta.file!);
		}
		if (files.length !== 0) {
			const { absolutePaths } = browser.getFilePaths?.(files) ?? { absolutePaths: [] };
			Directory?.readdir(absolutePaths)
				.then((dir: FileNode[]) => {
					const path = File?.path(targetPath) ?? targetPath;
					return copy.cut
						? Directory!.moveFiles(path, dir)
						: Directory!.saveFiles(files).then(() => Directory!.copyFiles(path, dir));
				})
				.finally(() => {
					Directory?.update();
				});
		}
		if (copy.cut) {
			Clipboard?.write('yami.no-files', null);
		}
	}
}

function deleteFiles(): void {
	const node = el.value as FileBodyPaneApi;
	const files: FileNode[] = [];
	const { selections: sels } = { selections };
	if (!sels.some((s) => s === Directory?.assets)) {
		const els = elements;
		for (const file of sels) {
			const { element } = file.getContext(node);
			if (els.includes(element!)) {
				files.push(file);
			}
		}
	}
	const { length } = files;
	if (length === 0) return;
	const get = Local?.createGetter('confirmation') ?? (() => '');
	if (length === 1 && files[0] instanceof FileItem) {
		// 相关列表形状由宿主定义（`FileRelatedList = unknown`），body 只读约定俗成的 `isEmpty`
		const list = Reference?.findRelated(files[0].meta!.guid) as
			| { isEmpty?: boolean }
			| null
			| undefined;
		if (!list?.isEmpty) {
			Reference?.openList(list);
			return Window?.confirm(
				{
					message: get('deleteReferencedFile').replace(
						'<filename>',
						files[0].alias ?? files[0].name
					)
				},
				[
					{
						label: get('yes'),
						click: () => {
							Directory?.deleteFiles(files).then(() => {
								return Directory?.update();
							});
						}
					},
					{
						label: get('no')
					}
				]
			);
		}
	}
	return Window?.confirm(
		{
			message:
				length === 1
					? get('deleteSingleFile').replace('<filename>', files[0].alias ?? files[0].name)
					: get('deleteMultipleFiles').replace('<number>', String(length))
		},
		[
			{
				label: get('yes'),
				click: () => {
					Directory?.deleteFiles(files).then(() => {
						return Directory?.update();
					});
				}
			},
			{
				label: get('no')
			}
		]
	);
}

function bindRenameInput(target: unknown): void {
	renameInput.value = target instanceof HTMLInputElement ? target : null;
}

function onRenameInput(event: Event): void {
	if (!renaming.value) return;
	renaming.value.value = (event.target as HTMLInputElement).value;
}

function onRenameBeforeInput(event: InputEvent): void {
	if (event.inputType === 'insertText' && typeof event.data === 'string') {
		if (/[\\/:*?"<>|]/.test(event.data)) {
			event.preventDefault();
			event.stopPropagation();
		}
	}
}

function onRenameKeydown(event: KeyboardEvent): void {
	event.stopPropagation();
	switch (event.code) {
		case 'Enter':
		case 'NumpadEnter':
		case 'Escape': {
			renameInput.value?.blur();
			const content = contentEl.value;
			if (content) focusWithOptions(content, { preventScroll: true });
			break;
		}
	}
}

function onRenameBlur(): void {
	const state = renaming.value;
	if (!state) return;
	renaming.value = null;
	renameInput.value = null;
	const file = flatFiles[state.index];
	if (!file) return;
	const name = state.value.trim();
	if (!name) return;
	let filename = name;
	if (file instanceof FileItem) {
		const guid = file.meta?.guid;
		if (typeof guid === 'string') {
			filename += '.' + guid;
		}
		filename += file.extname ?? '';
	}
	if (filename === file.name) return;
	const dir = Path?.dirname(file.path) ?? '';
	const path = File?.path(`${dir}/${filename}`) ?? `${dir}/${filename}`;
	FSP?.stat(path, FolderItem?.bigint)
		.then((stats: FileNodeStats) => {
			if (stats.ino === file.stats!.ino) {
				throw new Error('same file');
			}
		})
		.catch((_error: unknown) => {
			return FSP?.rename(File?.path(file.path) ?? file.path, path).then(() => {
				return Directory?.update();
			});
		});
}

function rename(file: FileNode): void {
	const content = contentEl.value;
	if (
		document.activeElement === content &&
		file !== Directory?.assets &&
		renaming.value === null
	) {
		const index = flatFiles.indexOf(file);
		if (index < 0) return;
		renaming.value = { index, value: file.basename ?? file.name };
		void nextTick(() => {
			renameInput.value?.focus();
			renameInput.value?.select();
		});
	}
}

function cancelRenaming(): void {
	if (timer.target) {
		timer.target = null;
	}
	if (timer.running) {
		timer.running = false;
		timer.remove();
	}
}

function importFiles(): void {
	const { nav } = props.links;
	const folders = (nav?.getSelections?.() ?? []) as FileNode[];
	if (folders.length !== 1) return;
	const folder = folders[0];
	const dialogs: { import?: string; export?: string } = Editor?.config.dialogs ?? {};
	const location = Path?.normalize(dialogs.import!) ?? '';
	const images = ['png', 'jpg', 'jpeg', 'cur', 'webp'];
	const audio = ['mp3', 'm4a', 'ogg', 'wav', 'flac'];
	const videos = ['mp4', 'mkv', 'webm'];
	const fonts = ['ttf', 'otf', 'woff', 'woff2'];
	File?.showOpenDialog({
		defaultPath: location,
		filters: [
			{
				name: 'Resources',
				extensions: [...images, ...audio, ...videos, ...fonts]
			},
			{ name: 'Images', extensions: images },
			{ name: 'Audio', extensions: audio },
			{ name: 'Videos', extensions: videos },
			{ name: 'Fonts', extensions: fonts }
		],
		properties: ['multiSelections']
	}).then(({ filePaths }: { filePaths: string[] }) => {
		if (filePaths.length !== 0) {
			const dir = folder.path;
			const promises: Promise<unknown>[] = [];
			const length = filePaths.length;
			for (let i = 0; i < length; i++) {
				const src = Path?.slash(filePaths[i]) ?? filePaths[i];
				const ext = Path?.extname(src) ?? '';
				const base = Path?.basename(src, ext) ?? src;
				const dst = File?.getFileName(dir, base, ext)?.route ?? '';
				promises.push(FSP?.copyFile(src, dst) ?? Promise.resolve());
			}
			Promise.all(promises).then(() => {
				return Directory?.update();
			});
			if (dialogs && filePaths.length > 0) {
				dialogs.import = Path?.slash(Path?.dirname(filePaths[0]) ?? '') ?? '';
			}
		}
	});
}

function exportFile(): void {
	const files = selections;
	const dialogs: { import?: string; export?: string } = Editor?.config.dialogs ?? {};
	if (files.length === 1 && files[0] instanceof FileItem) {
		const file = files[0];
		const name = (file.basename ?? file.name) + (file.extname ?? '');
		File?.showSaveDialog({
			defaultPath: Path?.resolve(dialogs.export!, name) ?? name
		})
			.then(({ filePath }: { filePath?: string }) => {
				if (filePath) {
					dialogs.export = Path?.slash(Path?.dirname(filePath) ?? '') ?? '';
					return FSP?.copyFile(File?.path(file.path) ?? file.path, filePath);
				}
			})
			.finally(() => {
				Directory?.update();
			});
	} else {
		File?.showOpenDialog({
			defaultPath: Path?.normalize(dialogs.export!) ?? '',
			properties: ['openDirectory']
		})
			.then(({ filePaths }: { filePaths: string[] }) => {
				if (filePaths.length === 1) {
					const dirPath = filePaths[0];
					dialogs.export = Path?.slash(dirPath) ?? '';
					return Directory?.readdir(
						files.map((file) => File?.path(file.path) ?? file.path)
					).then((dir: FileNode[]) => {
						return Directory?.copyFiles(dirPath, dir, '');
					});
				}
			})
			.finally(() => {
				Directory?.update();
			});
	}
}

/**
 * 当前选中项。以前是元素上的 `selections` 属性，现在只给方法
 * ——「读状态」和「改状态」不再共用一条元素通道。
 */
function getSelections(): FileNode[] {
	return selections;
}

/**
 * 当前可见行（按行槽位的顺序）。选择器窗口的「搜索框回车 = 只有一行时确认选中」
 * 需要这条数据；直接暴露 `elements` 数组会把渲染簿记变成对外状态，所以给一份投影。
 */
function getRowFiles(): FileNode[] {
	const files: FileNode[] = [];
	const length = elements?.count ?? 0;
	for (let i = 0; i < length; i++) {
		const element = elements[i];
		if (element !== undefined) files.push(element.file);
	}
	return files;
}

/**
 * 可见行数（head 在搜索模式要显示「N 个文件」）。
 * 不暴露 `elements` 数组本身：它是渲染簿记，外部只需要这个数。
 */
function getFileCount(): number {
	return elements?.count ?? 0;
}

function clearElements(start: number): void {
	const els = elements;
	if (els.length > 256 && els.length !== start) {
		els.length = start;
	}
	let i = start;
	while (els[i] !== undefined) {
		els[i++] = undefined;
	}
}

function clear(): HTMLElement {
	const node = el.value as FileBodyPaneApi;
	unselect();
	clearElements(0);
	elements.count = 0;
	elements.start = -1;
	elements.end = -1;
	resetContentStyle();
	rebuildRowDescriptors(0, 0, 0);
	return node;
}

function keydown(event: KeyboardEvent): void {
	const node = el.value as FileBodyPaneApi;
	if ((event as KeyboardEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey) {
		switch (event.code) {
			case 'ArrowUp':
				node.scrollTop -= 20;
				break;
			case 'ArrowDown':
				node.scrollTop += 20;
				break;
			case 'KeyA':
				selectAll();
				break;
			default:
				return;
		}
		event.stopImmediatePropagation();
	} else if (event.altKey) {
		return;
	} else {
		switch (event.code) {
			case 'Space':
				event.preventDefault();
				return;
			case 'Enter':
			case 'NumpadEnter': {
				const files = selections;
				if (files.length === 1) {
					const file = files[0];
					const { element } = file.getContext(node);
					if (elements.includes(element!)) {
						openFile(file);
					}
				}
				break;
			}
			case 'Delete':
				deleteFiles();
				break;
			case 'Escape':
			case 'Backspace': {
				const { browser } = props.links;
				if (!browser.backToParentFolder!()) return;
				break;
			}
			case 'ArrowLeft':
				event.preventDefault();
				switch (viewMode) {
					case 'list':
						selectRelativeInGridMode('prev-line');
						break;
					default:
						selectRelativeInGridMode('prev');
						break;
				}
				break;
			case 'ArrowRight':
				event.preventDefault();
				switch (viewMode) {
					case 'list':
						selectRelativeInGridMode('next-line');
						break;
					default:
						selectRelativeInGridMode('next');
						break;
				}
				break;
			case 'ArrowUp':
				event.preventDefault();
				switch (viewMode) {
					case 'list':
						selectRelativeInGridMode('prev');
						break;
					default:
						selectRelativeInGridMode('prev-line');
						break;
				}
				break;
			case 'ArrowDown':
				event.preventDefault();
				switch (viewMode) {
					case 'list':
						selectRelativeInGridMode('next');
						break;
					default:
						selectRelativeInGridMode('next-line');
						break;
				}
				break;
			case 'F2': {
				const files = selections;
				if (files.length === 1) {
					cancelRenaming();
					rename(files[0]);
				}
				break;
			}
			default:
				return;
		}
		event.stopImmediatePropagation();
	}
}

function pointerdown(event: PointerEvent): void {
	const node = el.value as FileBodyPaneApi;
	cancelRenaming();
	switch (event.button) {
		case 0:
		case 2: {
			let element = event.target as HTMLElement;
			const content = contentEl.value as HTMLElement;
			if (event.button === 2) {
				focusWithOptions(content, { preventScroll: true });
			}
			if (element === content) {
				element = node;
			}
			if (element === node) {
				if (node.contains(document.activeElement as Node) && isInContent(node, event)) {
					unselect();
				}
			} else {
				if (hasClass(element, 'file-body-icon') || hasClass(element, 'file-body-name')) {
					element = element.parentNode as HTMLElement;
				}
				if (hasClass(element, 'file-body-item')) {
					if (event.altKey && (element as FileNodeItemApi).file instanceof FileItem) {
						Reference?.openRelated((element as FileNodeItemApi).file.meta!.guid);
						event.preventDefault();
						event.stopImmediatePropagation();
						return;
					}
					const sels = selections;
					const length = sels.length;
					if (
						(event as PointerEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey &&
						length !== 0
					) {
						const els = elements;
						const files = Array.from(sels);
						for (let i = length - 1; i >= 0; i--) {
							const { element } = files[i].getContext(node);
							if (!els.includes(element!)) {
								files.splice(i, 1);
							}
						}
						if (!sels.includes((element as FileNodeItemApi).file)) {
							files.push((element as FileNodeItemApi).file);
							select(...files);
						} else if (event.button === 0) {
							const file = (element as FileNodeItemApi).file;
							const index = files.indexOf(file);
							if (index !== -1) files.splice(index, 1);
							pendingPress = { element, commit: () => select(...files) };
							pressing = onPendingPointerup;
							pressingActive.value = true;
						}
						return;
					}
					if (event.shiftKey && length !== 0) {
						const els = elements;
						let start = els.indexOf(element as FileNodeItemApi);
						let end = start;
						for (let i = 0; i < length; i++) {
							const { element } = sels[i].getContext(node);
							const index = els.indexOf(element!);
							if (index !== -1) {
								start = Math.min(start, index);
								end = Math.max(end, index);
							}
						}
						if (start !== -1) {
							const slice = els.slice(start, end + 1);
							select(...slice.map((element) => element!.file));
							return;
						}
					}
					if (!isRowSelected((element as FileNodeItemApi).file)) {
						switch (event.button) {
							case 0:
								activateCurrentFile((element as FileNodeItemApi).file);
								break;
							case 2:
								select((element as FileNodeItemApi).file);
								break;
						}
					} else if (event.button === 0) {
						if (length > 1) {
							pendingPress = {
								element,
								commit: () => select((element as FileNodeItemApi).file)
							};
							pressing = onPendingPointerup;
							pressingActive.value = true;
						} else {
							activateCurrentFile((element as FileNodeItemApi).file);
							if (
								Menu?.() === 'closed' &&
								document.activeElement === content &&
								(event.target as HTMLElement).classList.contains('file-body-name')
							) {
								timer.target = event.target as HTMLElement;
							}
						}
					}
				}
			}
			if (event.target === node) {
				event.preventDefault();
				focusWithOptions(content, { preventScroll: true });
			}
			break;
		}
		case 3: {
			const { browser } = props.links;
			browser.backToParentFolder!();
			break;
		}
	}
}

function pointerup(event: PointerEvent): void {
	const node = el.value as FileBodyPaneApi;
	const content = contentEl.value as HTMLElement;
	switch (event.button) {
		case 0:
			if (document.activeElement === content && timer.target === event.target) {
				timer.running = true;
				timer.elapsed = 0;
				timer.add();
			}
			break;
		case 2:
			if (document.activeElement === content && popupEventEnabled) {
				const popup = new Event('popup') as FileBodyEvent;
				popup.raw = event;
				popup.clientX = event.clientX;
				popup.clientY = event.clientY;
				node.dispatchEvent(popup);
			}
			break;
	}
}

function doubleclick(event: Event): void {
	let element = event.target as HTMLElement;
	if (hasClass(element, 'file-body-icon') || hasClass(element, 'file-body-name')) {
		element = element.parentNode as HTMLElement;
	}
	if (hasClass(element, 'file-body-item')) {
		event.preventDefault();
		cancelRenaming();
		openFile((element as FileNodeItemApi).file);
	}
}

function wheel(event: WheelEvent): void {
	const node = el.value as FileBodyPaneApi;
	const { deltaY } = event;
	if (deltaY !== 0) {
		if ((event as WheelEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey) {
			event.preventDefault();
			const idx = viewIndex!;
			const delta = Math.sign(-deltaY);
			return setViewIndex(idx + delta);
		}
		if (viewMode === 'list' && node.clientWidth < node.scrollWidth) {
			node.scrollLeft += deltaY < 0 ? -60 : 60;
		}
	}
}

function windowKeydown(event: KeyboardEvent): void {
	if (event.altKey) {
		switch (event.code) {
			case 'AltLeft':
				if (!Window?.getTopWindow() || Window?.getTopWindow()?.id === 'selector') {
					addClass(contentEl.value, 'alt');
					altHintActive.value = true;
				}
				break;
		}
	}
}

function windowKeyup(event: KeyboardEvent): void {
	if (!event.altKey) {
		switch (event.code) {
			case 'AltLeft':
				removeClass(contentEl.value, 'alt');
				altHintActive.value = false;
				break;
		}
	}
}

function windowPointermove(event: PointerEvent): void {
	if (!event.altKey) {
		removeClass(contentEl.value, 'alt');
		altHintActive.value = false;
	}
}

function on(
	type: string,
	listener: (event: Event) => void,
	options?: boolean | AddEventListenerOptions
): void {
	const node = el.value as FileBodyPaneApi;
	node.addEventListener(type, listener, options);
	switch (type) {
		case 'open':
			openEventEnabled = true;
			break;
		case 'select':
			selectEventEnabled = true;
			break;
		case 'unselect':
			unselectEventEnabled = true;
			break;
		case 'popup':
			popupEventEnabled = true;
			break;
	}
}

/** window 上的 `resize` / `keydown` 处理器。 */
const onWindowResize = (): void => {
	const node = el.value;
	if (!node) return;
	requestAnimationFrame(() => {
		if (node.clientHeight > 0 && elements.count > 0) {
			computeGridProperties();
			elements.start = -1;
			elements.end = -1;
			resize();
		}
	});
};

useEventListener(window, 'resize', onWindowResize);
useEventListener(window, 'keydown', (event) => windowKeydown(event as KeyboardEvent)); // Alt 提示期间才挂的两个：见 `altHintActive`
useEventListener(window, 'keyup', (event) => windowKeyup(event as KeyboardEvent), {
	enabled: altHintActive
});
useEventListener(window, 'pointermove', (event) => windowPointermove(event as PointerEvent), {
	enabled: altHintActive
});

let resizeRaf = 0;
const scrollResize = (): void => {
	if (resizeRaf) return;
	resizeRaf = requestAnimationFrame(() => {
		resizeRaf = 0;
		resize();
	});
};

onMounted(() => {
	const node = el.value as FileBodyPaneApi;

	timerCallback = () => {
		const files = selections;
		if (files.length === 1) {
			const file = files[0];
			const target = timer.target;
			const context = file.getContext(node);
			const element = context.element;
			if (element!.contains(target)) {
				rename(file);
			}
		}
		timer.target = null;
		timer.running = false;
	};

	elements = Object.assign([], {
		count: 0,
		start: -1,
		end: -1,
		cpl: -1
	});

	attachDoubleclick(node, doubleclick);

	if (typeof ResizeObserver !== 'undefined') {
		resizeObserver = new ResizeObserver(() => {
			requestAnimationFrame(() => {
				if (node.clientHeight > 0 && elements.count > 0) {
					computeGridProperties();
					elements.start = -1;
					elements.end = -1;
					resize();
				}
			});
		});
		resizeObserver.observe(node);
	}
});

onBeforeUnmount(() => {
	timer.remove();
	resizeObserver?.disconnect?.();
});

/**
 * body 的对外契约：之前 `attachApi` 挂到根元素上的能力全部改成实例成员。
 *
 * `content` / `activeFile` / `pressing` / `viewIndex` / `textBox` 是
 * **状态与 DOM 句柄**（不是控件方法）：head 要聚焦内容区、拖拽流程要判断是否正在改名、
 * 选择器窗口要读「当前可见行」（`getRowFiles()`）和视图索引，所以按句柄暴露。
 * 选中项只经 `getSelections()` 取，不再有 `selections` 属性。
 */
defineExpose({
	setViewIndex,
	updateViewMode,
	updateFiles,
	resize,
	getRowModel,
	getGridMetrics,
	getVisibleRange,
	computeGridProperties,
	updateContentSize,
	updateContentOffset,
	resetContentStyle,
	createFlatItems,
	select,
	selectAll,
	unselect,
	getSelections,
	getFileCount,
	getRowFiles,
	selectByPath,
	selectDefault,
	selectRelativeInGridMode,
	getDirName,
	createFolder,
	showInExplorer,
	openFileLocation,
	openFile,
	copyFiles,
	pasteFiles,
	deleteFiles,
	rename,
	cancelRenaming,
	importFiles,
	exportFile,
	clearElements,
	clear,
	selectActiveFile,
	deactivateFile,
	setActivateFile,
	on,
	el,
	get content() {
		return contentEl.value;
	},
	get activeFile() {
		return activeFile;
	},
	get viewIndex() {
		return viewIndex;
	},
	get textBox() {
		return renameInput.value;
	},
	get pressing() {
		return pressing;
	},
	set pressing(value: ((event: PointerEvent) => void) | null) {
		pressing = value;
		pressingActive.value = value === onPendingPointerup;
	}
});
</script>

<style module lang="scss">
:global(:where(.file-body-pane)) {
	position: absolute;
	left: 18%;
	right: 0;
	top: 24px;
	height: calc(100% - 24px);
	overflow-x: hidden;
	overflow-y: auto;
}

:global(:where(.file-body-pane.horizontal)) {
	overflow-x: auto;
	overflow-y: hidden;
}

:global(:where(.file-body-item)) {
	border-radius: 2px;
}

:global(:where(.file-body-item:hover)) {
	background-color: var(--list-item-background-hover);
}

:global(:where(.file-body-item.drop-target)) {
	background-color: var(--drop-target-background);
}

:global(:where(.file-body-content:focus > .file-body-item.selected)) {
	color: var(--ym-color-contrast);
	background-color: var(--selected-background);
}

:global(:where(.file-body-content:not(:focus) > .file-body-item:not(:focus-within).selected)) {
	background-color: var(--selected-background-blur);
}

:global(:where(.file-body-content.alt > .file-item)) {
	cursor: pointer;
}

:global(:where(.file-body-content.alt > .file-item:hover)) {
	background-color: var(--command-global-event-link-background);
}

:global(:where(.file-body-icon)) {
	display: block;
	pointer-events: none;
	background-position: center;
	background-repeat: no-repeat;
	background-size: 100%;
}

:global(:where(:focus > .selected > .file-body-icon.icon-folder)) {
	background-color: var(--folder-icon-color-selected);
}

:global(:where(.file-body-icon.icon-folder)) {
	background-color: var(--folder-icon-color);
	mask-image: url(../../../Images/folder_folded.png?no-inline);
	-webkit-mask-image: url(../../../Images/folder_folded.png?no-inline);
	mask-size: 100%;
	-webkit-mask-size: 100%;
}

:global(:where(.file-body-icon.icon-file-scene)) {
	background-image: url(../../../Images/file_scene.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-ui)) {
	background-image: url(../../../Images/file_ui.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-animation)) {
	background-image: url(../../../Images/file_animation.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-particle)) {
	background-image: url(../../../Images/file_particle.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-actor)) {
	background-image: url(../../../Images/file_actor.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-cube)) {
	background-image: url(../../../Images/file_cube.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-trigger)) {
	background-image: url(../../../Images/file_trigger.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-tileset)) {
	background-image: url(../../../Images/file_tileset.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-font)) {
	background-image: url(../../../Images/file_font.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-event)) {
	font-family: var(--font-family-bold);
	font-weight: bold;
	text-align: center;
	color: var(--ym-color-file-event);
	background-image: url(../../../Images/file_other.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-icon.icon-file-event.disabled)) {
	opacity: 0.25;
}

:global(:where(.file-body-icon.icon-file-script)) {
	color: var(--ym-color-file-script);
}

:global(:where(.file-body-icon.icon-file-audio)) {
	font-family: var(--font-family-symbol);
	color: var(--ym-color-file-audio);
}

:global(:where(.file-body-icon.icon-file-video)) {
	font-family: var(--font-family-symbol);
	color: var(--ym-color-file-video);
}

:global(:where(.file-body-icon.icon-file-other)) {
	font-family: var(--font-family-bold);
	font-weight: bold;
	text-align: center;
	color: var(--ym-color-file-other);
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
	background-image: url(../../../Images/file_other.png?no-inline);
	opacity: 0.8;
}

:global(:where(.file-body-name)) {
	display: -webkit-box;
	height: 30px;
	overflow: hidden;
	white-space: break-spaces;
	text-overflow: ellipsis;
	word-break: break-word;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	-webkit-box-orient: vertical;
}

:global(:where(.file-body-text-box)) {
	display: inline-block;
	position: static;
	width: 100%;
	text-indent: 0;
	border-color: var(--input-border-color) !important;
}

:global(:where(.file-body-text-box-input)) {
	position: static;
	padding: 2px;
	text-align: inherit;
	vertical-align: top;
	color: var(--text-color-rename);
}

:global(:where(.file-body-content.list)) {
	display: block;
	position: relative;
	padding: 0;
	text-align: left;

	height: 100%;
	font-size: 1em;
	line-height: 20px;
}

:global(:where(.file-body-content.list > .file-body-item)) {
	position: absolute;
	width: 240px;
	height: 20px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.file-body-content.list > .file-body-item > .file-body-icon)) {
	display: inline-block;
	vertical-align: top;
	margin: 2px;
	width: 16px;
	height: 16px;
	line-height: 16px;
	image-rendering: auto !important;
}

:global(:where(.file-body-content.list > .file-body-item > .file-body-icon.icon-file-event)) {
	padding-top: 1px;
	font-size: 0.5em;
}

:global(:where(.file-body-content.list > .file-body-item > .file-body-icon.icon-file-other)) {
	padding-top: 1px;
	font-size: 0.4em;
}

:global(:where(.file-body-content.list > .file-body-item > .file-body-name)) {
	display: inline-block;
	vertical-align: top;
	width: 220px;
	height: 20px;
	white-space: pre;
}

:global(:where(.file-body-content.small)) {
	display: block;
	position: relative;
	padding: 0;
	text-align: center;
	justify-content: space-evenly;
	grid-column-gap: 2px;
	grid-row-gap: 2px;
	grid-template-columns: repeat(auto-fill, 40px);
	grid-template-rows: repeat(auto-fill, 72px);
	font-size: 0.9em;
	line-height: 15px;
}

:global(:where(.file-body-content.small > .file-body-item)) {
	position: absolute;
	width: 40px;
	height: 72px;
}

:global(:where(.file-body-content.small > .file-body-item > .file-body-icon)) {
	margin: 4px;
	width: 32px;
	height: 32px;
	line-height: 32px;
}

:global(:where(.file-body-content.small > .file-body-item > .file-body-icon.icon-file-event)) {
	padding-top: 2px;
	font-size: 1em;
}

:global(:where(.file-body-content.small > .file-body-item > .file-body-icon.icon-file-other)) {
	padding-top: 2px;
	font-size: 0.8em;
}

:global(:where(.file-body-content.medium)) {
	display: block;
	position: relative;
	padding: 0;
	text-align: center;
	justify-content: space-evenly;
	grid-column-gap: 2px;
	grid-row-gap: 2px;
	grid-template-columns: repeat(auto-fill, 72px);
	grid-template-rows: repeat(auto-fill, 104px);
	font-size: 1em;
	line-height: 15px;
}

:global(:where(.file-body-content.medium > .file-body-item)) {
	position: absolute;
	width: 72px;
	height: 104px;
}

:global(:where(.file-body-content.medium > .file-body-item > .file-body-icon)) {
	margin: 4px;
	width: 64px;
	height: 64px;
	line-height: 64px;
}

:global(:where(.file-body-content.medium > .file-body-item > .file-body-icon.icon-file-event)) {
	padding-top: 4px;
	font-size: 2em;
}

:global(:where(.file-body-content.medium > .file-body-item > .file-body-icon.icon-file-other)) {
	padding-top: 4px;
	font-size: 1.6em;
}

:global(:where(.file-body-content.large)) {
	display: block;
	position: relative;
	padding: 0;
	text-align: center;
	justify-content: space-evenly;
	grid-column-gap: 2px;
	grid-row-gap: 2px;
	grid-template-columns: repeat(auto-fill, 136px);
	grid-template-rows: repeat(auto-fill, 168px);
	font-size: 1em;
	line-height: 15px;
}

:global(:where(.file-body-content.large > .file-body-item)) {
	position: absolute;
	width: 136px;
	height: 168px;
}

:global(:where(.file-body-content.large > .file-body-item > .file-body-icon)) {
	margin: 4px;
	width: 128px;
	height: 128px;
	line-height: 128px;
}

:global(:where(.file-body-content.large > .file-body-item > .file-body-icon.icon-file-event)) {
	padding-top: 8px;
	font-size: 4em;
}

:global(:where(.file-body-content.large > .file-body-item > .file-body-icon.icon-file-other)) {
	padding-top: 8px;
	font-size: 3.2em;
}

:global(:where(.file-body-content.huge)) {
	display: block;
	position: relative;
	padding: 0;
	text-align: center;
	justify-content: space-evenly;
	grid-column-gap: 2px;
	grid-row-gap: 2px;
	grid-template-columns: repeat(auto-fill, 264px);
	grid-template-rows: repeat(auto-fill, 296px);
	font-size: 1em;
	line-height: 15px;
}

:global(:where(.file-body-content.huge > .file-body-item)) {
	position: absolute;
	width: 264px;
	height: 296px;
}

:global(:where(.file-body-content.huge > .file-body-item > .file-body-icon)) {
	margin: 4px;
	width: 256px;
	height: 256px;
	line-height: 256px;
}

:global(:where(.file-body-content.huge > .file-body-item > .file-body-icon.icon-file-event)) {
	padding-top: 16px;
	font-size: 8em;
}

:global(:where(.file-body-content.huge > .file-body-item > .file-body-icon.icon-file-other)) {
	padding-top: 16px;
	font-size: 6.4em;
}
</style>
