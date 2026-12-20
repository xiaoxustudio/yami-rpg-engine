<template>
	<div
		class="file-nav-pane"
		ref="el"
		tabindex="-1"
		:data-v-ref="''"
		@scroll="resize"
		@keydown="keydown"
		@pointerdown="panePointerdown"
		@pointerup="pointerup"
		@select="listSelect"
	>
		<div
			v-for="row in visibleRows"
			:key="row.key"
			:ref="(target) => bindRowElement(row, target)"
			class="file-nav-item"
			:class="{ selected: isSelectedFile(row.file) }"
			:style="rowStyle(row)"
		>
			<span
				class="folder-mark"
				:class="{ expanded: row.expanded }"
				:style="{ visibility: row.markVisible ? 'inherit' : 'hidden' }"
			/>
			<span class="file-nav-icon icon-folder" :class="{ expanded: row.expanded }" />
			<span v-if="renaming?.index === row.index" class="file-nav-text-box">
				<input
					:ref="bindRenameInput"
					class="file-nav-text-box-input"
					:value="renaming.value"
					@input="onRenameInput"
					@beforeinput="onRenameBeforeInput"
					@keydown="onRenameKeydown"
					@select.stop
					@blur="onRenameBlur"
				/>
			</span>
			<template v-else>{{ row.name }}</template>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, onMounted, onBeforeUnmount } from 'vue';
import { hasClass, hasScrollBar, rect, attachDoubleclick } from '@ui-kit/utils/dom';
import {
	computeRowMargins,
	computeVisibleRange,
	type VisibleRange
} from '@ui-kit/utils/common-list';
import {
	PATH_LITE_DEFAULTS,
	FILE_SYSTEM_LITE_DEFAULTS,
	DIRECTORY_READ_DEFAULTS,
	type PathLiteHost,
	type FileSystemLiteHost,
	type DirectoryNavHost
} from '@ui-kit/components/business/file-browser/host';
import { createFileNavCore } from './file-nav-pane-core';
import { createPayloadEvent } from '@ui-kit/utils/payload-event';
import { useEventListener } from '@ui-kit/composables/useEventListener';

const core = createFileNavCore();

interface FileItem {
	name: string;
	path: string;
	stats: { ino: unknown };
	parent?: FileItem | null;
	subfolders: FileItem[];
	getContext(element: HTMLElement): FileItemContext;
}

/**
 * 条目上下文：`element` 是行元素（DOM 形态由 nav 自己补，见 `createFolderElement`），
 * 宿主侧实现只需要交出元素与展开位；`expanded` 可选，未实现折叠的宿主可以不填。
 */
interface FileItemContext {
	element?: HTMLElement;
	expanded?: boolean;
}

interface FolderElement extends HTMLElement {
	file: FileItem;
	context: FileItemContext;
	fileIcon?: HTMLElement;
	folderMark?: HTMLElement;
	textNode?: Text;
	textIndent?: number;
}

interface FolderRow {
	key: number;
	index: number;
	file: FileItem;
	indent: number;
	expanded: boolean;
	markVisible: boolean;
	name: string;
	element?: FolderElement;
}

interface FolderElements extends Array<FolderRow> {
	versionId: number;
	count: number;
	start: number;
	end: number;
	head: unknown;
	foot: unknown;
}

interface FolderItemList extends Array<FileItem> {
	sorted?: boolean;
}

interface RenameTimer {
	target: EventTarget | null;
	running: boolean;
	elapsed: number;
	timeoutId: ReturnType<typeof setTimeout> | null;
	add(): void;
	remove(): void;
}

/**
 * 外层 `YMFileBrowser` 交下来的显式句柄表。
 *
 * 这里只放**数据/方法句柄**，不再由外层把同一个对象挂到元素上：
 * nav 自己也是这张表里的 `nav`（组件实例），任何需要 DOM 的地方走 `links.nav.el`。
 */
interface FileBrowserLinks {
	browser?: {
		display?: string;
		backupFolders?: unknown[];
		update?(): void;
		restoreDisplay?(): void;
	};
	nav?: unknown;
	body?: unknown;
	[key: string]: unknown;
}

/**
 * nav 的根元素本身**不挂任何东西**：`elements` 这类簿记只活在模块作用域里，
 * 共享的 `common-list` 若需要它，由 `listView()` 适配视图补上。
 */

interface Props {
	links: FileBrowserLinks;
	/** nav 的树只按「排序/取目录/刷新/根/inoMap」使用宿主目录，不承诺条目形状 */
	directoryApi?: DirectoryNavHost;
	fileSystem?: FileSystemLiteHost;
	pathUtil?: PathLiteHost;
	menuState?: () => string;
}

const props = withDefaults(defineProps<Props>(), {
	directoryApi: () => DIRECTORY_READ_DEFAULTS,
	fileSystem: () => FILE_SYSTEM_LITE_DEFAULTS,
	pathUtil: () => PATH_LITE_DEFAULTS,
	menuState: () => ''
});

const el = ref<HTMLElement>();

const timer: RenameTimer = {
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

let timerCallback: () => void = () => {};

let elements: FolderElements;
let selections: FileItem[] = [];
const rows = shallowRef<FolderRow[]>([]);
const range = ref<VisibleRange>({ start: 0, end: 0 });
const headFoot = ref({ marginTop: 0, marginBottom: 0 });
const selectedVersion = ref(0);
const renaming = ref<{ index: number; value: string } | null>(null);
const renameInput = ref<HTMLInputElement | null>(null);
const rowKeyMap = new WeakMap<FileItem, number>();
let rowKeySeq = 0;
const rowByElement = new WeakMap<HTMLElement, FolderRow>();
let pressing: ((event: PointerEvent) => void) | null = null;
let selectEventEnabled = false;
let resizeObserver: ResizeObserver | null = null;

let pendingPress: { element: HTMLElement; files: FileItem[] } | null = null;

const pressingActive = ref(false);

const onPendingPointerup = (event: Event): void => {
	if (pressing !== onPendingPointerup) return;
	pressing = null;
	pressingActive.value = false;
	const intent = pendingPress;
	pendingPress = null;
	if (!intent) return;
	if (intent.element.contains((event as PointerEvent).target as Node)) {
		select(...intent.files);
	}
};

useEventListener(window, 'pointerup', onPendingPointerup, { enabled: pressingActive });

useEventListener(window, 'dirchange', dirchange);

/**
 * 窗格根元素上的 `pointerdown`。
 *
 * 同一元素同一事件类型只能有一个模板 `@`，
 * 故合并成一个处理器，并**保持原执行顺序**（先指针捕获，再选择）。
 */
function panePointerdown(event: PointerEvent): void {
	const node = el.value!;
	if (event.button === 0 && event.target === node) {
		const nodeRect = rect(node);
		if (event.offsetX >= nodeRect.width) {
			node.setPointerCapture(event.pointerId);
		}
	}
	pointerdown(event);
}

function load(...folders: FileItem[]): void {
	select(...folders);
	for (const ancestor of core.collectAncestorFolders(folders)) {
		ancestor.getContext(el.value!).expanded = true;
	}
	update();
	const { browser } = props.links;
	browser?.update?.();
}

function update(): void {
	const node = el.value!;
	const parentNode = node.parentNode as HTMLElement & {
		directory?: FolderItemList & { subfolders?: FolderItemList };
	};
	const { directory } = parentNode;
	const list: FolderRow[] = [];
	if (directory) collectRows(directory.subfolders ?? directory, 0, list);
	for (let i = 0; i < list.length; i++) list[i].index = i;
	const next = Object.assign(list, {
		versionId: 0,
		count: list.length,
		start: -1,
		end: -1,
		head: null,
		foot: null
	}) as FolderElements;
	elements = next;
	rows.value = list;
	range.value = { start: 0, end: 0 };
	resize();
}

function collectRows(dir: FolderItemList, indent: number, out: FolderRow[]): void {
	if (dir.sorted === undefined) {
		dir.sorted = true;
		props.directoryApi?.sortFiles(dir);
	}
	for (const file of dir) {
		const context = file.getContext(el.value!);
		const expanded = context.expanded === true;
		const state = core.computeFolderExpansionState(file, expanded);
		let key = rowKeyMap.get(file);
		if (key === undefined) {
			key = ++rowKeySeq;
			rowKeyMap.set(file, key);
		}
		out.push({
			key,
			index: out.length,
			file,
			indent,
			expanded,
			markVisible: state.markVisible,
			name: file.name
		});
		if (expanded && file.subfolders) collectRows(file.subfolders, indent + 1, out);
	}
}

const visibleRows = computed<FolderRow[]>(() =>
	rows.value.slice(range.value.start, range.value.end)
);

function updateHeadAndFoot(): void {
	const count = rows.value.length;
	const { start, end } = range.value;
	if (count === 0 || end <= start) {
		headFoot.value = { marginTop: 0, marginBottom: 0 };
		if (elements) {
			elements.head = null;
			elements.foot = null;
		}
		return;
	}
	headFoot.value = computeRowMargins(count, start, end, false);
	if (elements) {
		elements.head = rows.value[start] ?? null;
		elements.foot = rows.value[end - 1] ?? null;
	}
}

function resize(): void {
	const node = el.value;
	if (!node) return;
	const ch = node.clientHeight;
	const count = rows.value.length;
	if (ch === 0) return;
	let nextRange: VisibleRange = { start: 0, end: 0 };
	if (count > 0) nextRange = computeVisibleRange(node.scrollTop, ch, count);
	if (
		range.value.start !== nextRange.start ||
		range.value.end !== nextRange.end ||
		elements.start !== nextRange.start ||
		elements.end !== nextRange.end
	) {
		range.value = nextRange;
		elements.start = nextRange.start;
		elements.end = nextRange.end;
		elements.versionId++;
	}
	updateHeadAndFoot();
}

function rowStyle(row: FolderRow): Record<string, string> {
	const style: Record<string, string> = {
		textIndent: `${core.computeTextIndent(row.indent)}px`
	};
	const { start, end } = range.value;
	if (end > start) {
		if (row.index === start) style.marginTop = `${headFoot.value.marginTop}px`;
		if (row.index === end - 1) style.marginBottom = `${headFoot.value.marginBottom}px`;
	}
	return style;
}

function bindRowElement(row: FolderRow, target: unknown): void {
	if (!(target instanceof HTMLElement)) return;
	const node = target as FolderElement;
	const context = row.file.getContext(el.value!);
	node.file = row.file;
	node.context = context;
	context.element = node;
	node.fileIcon = (node.querySelector('.file-nav-icon') as HTMLElement | null) ?? undefined;
	node.folderMark = (node.querySelector('.folder-mark') as HTMLElement | null) ?? undefined;
	node.textIndent = core.computeTextIndent(row.indent);
	row.element = node;
	rowByElement.set(node, row);
}

function isSelectedFile(file: FileItem): boolean {
	void selectedVersion.value;
	return selections.includes(file);
}

function select(...files: FileItem[]): void {
	unselect();
	selections = files;
	selectedVersion.value++;
	if (selectEventEnabled) {
		const select = createPayloadEvent('select', {} as { value: FileItem[] });
		select.value = files;
		el.value!.dispatchEvent(select);
	}
}

function unselect(): void {
	const files = selections;
	if (files.length !== 0) {
		renameInput.value?.blur();
		selections = [];
		selectedVersion.value++;
	}
}

function selectRelative(direction: 'up' | 'down'): void {
	const els = elements;
	const count = els.count;
	if (count > 0) {
		const { selections: sels } = { selections };
		const indices: number[] = [];
		for (const file of sels) {
			indices.push(els.findIndex((row) => row.file === file));
		}
		const index = core.computeRelativeSelectionIndex(direction, count, indices);
		const file = els[index]?.file;
		if (!(sels.length === 1 && sels[0] === file)) {
			select(file!);
		}
		scrollToSelection();
	}
}

function scrollToSelection(mode: string = 'active'): void {
	const { selections: sels } = { selections };
	const node = el.value as HTMLElement & { innerHeight: number };
	if (sels.length === 1 && hasScrollBar(node)) {
		const selection = sels[0];
		const els = elements;
		const count = els.count;
		for (let i = 0; i < count; i++) {
			if (els[i]!.file === selection) {
				const scrollTop = core.computeScrollTop(mode, i, node.scrollTop, node.innerHeight);
				if (scrollTop === null) {
					return;
				}
				if (node.scrollTop !== scrollTop) {
					node.scrollTop = scrollTop;
				}
				break;
			}
		}
	}
}

function getSelections(): unknown[] {
	const { browser } = props.links;
	return core.resolveSelections(browser?.display, selections, browser?.backupFolders ?? []);
}

function bindRenameInput(target: unknown): void {
	renameInput.value = target instanceof HTMLInputElement ? target : null;
}

function onRenameInput(event: Event): void {
	if (!renaming.value) return;
	renaming.value.value = (event.target as HTMLInputElement).value;
}

function onRenameBeforeInput(event: InputEvent): void {
	if (
		event.inputType === 'insertText' &&
		typeof event.data === 'string' &&
		core.isForbiddenFileNameChar(event.data)
	) {
		event.preventDefault();
		event.stopPropagation();
	}
}

function onRenameKeydown(event: KeyboardEvent): void {
	event.stopPropagation();
	switch (event.code) {
		case 'Enter':
		case 'NumpadEnter':
		case 'Escape': {
			renameInput.value?.blur();
			el.value?.focus();
			break;
		}
	}
}

function onRenameBlur(): void {
	const state = renaming.value;
	if (!state) return;
	renaming.value = null;
	renameInput.value = null;
	const row = rows.value[state.index];
	if (!row) return;
	const file = row.file;
	const name = state.value.trim();
	if (!name || name === file.name) return;
	const dir = props.pathUtil?.dirname(file.path) ?? '';
	const path = props.fileSystem!.path(`${dir}/${name}`);
	if (!props.fileSystem!.existsSync(path)) {
		void props
			.fileSystem!.rename(props.fileSystem!.path(file.path), path)
			.then(() => props.directoryApi?.update() ?? Promise.resolve(false))
			.then((changed: boolean) => {
				if (changed) row.name = name;
			})
			.catch(() => undefined);
	}
}

function rename(file: FileItem): void {
	if (
		document.activeElement === el.value &&
		file !== (props.directoryApi?.assets as unknown) &&
		renaming.value === null
	) {
		const index = rows.value.findIndex((row) => row.file === file);
		if (index < 0) return;
		renaming.value = { index, value: file.name };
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

function clear(): HTMLElement {
	unselect();
	const node = el.value!;
	rows.value = [];
	range.value = { start: 0, end: 0 };
	elements.length = 0;
	elements.count = 0;
	elements.start = -1;
	elements.end = -1;
	elements.head = null;
	elements.foot = null;
	updateHeadAndFoot();
	return node;
}

function keydown(event: KeyboardEvent): void {
	const node = el.value!;
	if ((event as KeyboardEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey) {
		switch (event.code) {
			case 'ArrowUp':
				node.scrollTop -= 20;
				break;
			case 'ArrowDown':
				node.scrollTop += 20;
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
			case 'ArrowRight': {
				event.preventDefault();
				const files = selections;
				if (files.length === 1) {
					const file = files[0];
					if (file.subfolders.length !== 0) {
						const context = file.getContext(node);
						context.expanded = !context.expanded;
						update();
					}
				}
				break;
			}
			case 'ArrowUp':
				event.preventDefault();
				selectRelative('up');
				break;
			case 'ArrowDown':
				event.preventDefault();
				selectRelative('down');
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
	const node = el.value!;
	cancelRenaming();
	switch (event.button) {
		case 0:
		case 2: {
			let element = event.target as HTMLElement;
			if (hasClass(element, 'folder-mark')) {
				event.preventDefault();
				if (event.button === 0) {
					const file = (element.parentNode as FolderElement).file;
					const context = file.getContext(node);
					context.expanded = !context.expanded;
					update();
				}
			} else {
				if (hasClass(element, 'file-nav-icon')) {
					element = element.parentNode as HTMLElement;
				}
				if (hasClass(element, 'file-nav-item')) {
					const sels = selections;
					const length = sels.length;
					const pressedRow = rowByElement.get(element);
					const pressedFile = pressedRow?.file ?? (element as FolderElement).file;
					if (
						(event as PointerEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey &&
						length !== 0
					) {
						const files = Array.from(sels);
						if (!sels.includes(pressedFile)) {
							files.push(pressedFile);
							select(...files);
						} else if (length > 1) {
							const index = files.indexOf(pressedFile);
							if (index !== -1) files.splice(index, 1);
							pendingPress = { element, files };
							pressing = onPendingPointerup;
							pressingActive.value = true;
						}
						return;
					}
					if (event.shiftKey && length !== 0) {
						const els = elements;
						const indices: number[] = [];
						for (const file of sels) {
							indices.push(els.findIndex((row) => row.file === file));
						}
						const { start, end } = core.computeShiftSelectionRange(
							pressedRow?.index ?? -1,
							indices
						);
						if (start !== -1) {
							const slice = els.slice(start, end + 1);
							select(...slice.map((row) => row.file));
							return;
						}
					}
					if (!isSelectedFile(pressedFile)) {
						select(pressedFile);
					} else if (event.button === 0) {
						if (length > 1) {
							pendingPress = { element, files: [(element as FolderElement).file] };
							pressing = onPendingPointerup;
							pressingActive.value = true;
						} else if (
							props.menuState?.() === 'closed' &&
							document.activeElement === node &&
							event.clientX >
								rect((element as HTMLElement & { fileIcon: HTMLElement }).fileIcon)
									.right
						) {
							timer.target = event.target;
						}
					}
				}
			}
			break;
		}
	}
}

function pointerup(event: PointerEvent): void {
	const node = el.value!;
	switch (event.button) {
		case 0:
			if (document.activeElement === node && timer.target === event.target) {
				timer.running = true;
				timer.elapsed = 0;
				timer.add();
			}
			break;
	}
}

function doubleclick(event: Event): void {
	const node = el.value!;
	let element = event.target as HTMLElement;
	if (hasClass(element, 'file-nav-icon')) {
		element = element.parentNode as HTMLElement;
	}
	if (hasClass(element, 'file-nav-item')) {
		cancelRenaming();
		const folder = (element as FolderElement).file;
		if (folder.subfolders.length !== 0) {
			const context = folder.getContext(node);
			context.expanded = !context.expanded;
			update();
		}
	}
}

function listSelect(_event: Event): void {
	const { browser } = props.links;
	browser?.restoreDisplay?.();
	browser?.update?.();
}

function dirchange(_event: Event): void {
	const paths = core.resolveFolderPaths(getSelections(), props.directoryApi!.inoMap);
	const folders: unknown[] = paths.map((path) => props.directoryApi?.getFolder(path));
	const { browser } = props.links;
	switch (browser?.display) {
		case 'normal':
			unselect();
			load(...(folders as FileItem[]));
			break;
		case 'search':
			update();
			break;
	}
}

onMounted(() => {
	const node = el.value!;
	timerCallback = () => {
		const files = selections;
		if (files.length === 1) {
			const file = files[0];
			const target = timer.target;
			const context = file.getContext(node);
			const element = context.element;
			if (element && element.contains(target as Node)) {
				rename(file);
			}
		}
		timer.target = null;
		timer.running = false;
	};

	elements = Object.assign([], {
		versionId: 0,
		count: 0,
		start: -1,
		end: -1,
		head: null,
		foot: null
	});

	attachDoubleclick(node, doubleclick);
	selectEventEnabled = true;

	if (typeof ResizeObserver !== 'undefined') {
		resizeObserver = new ResizeObserver(() => {
			if (node.clientHeight > 0 && elements.count > 0) {
				resize();
			}
		});
		resizeObserver.observe(node);
	}
});

onBeforeUnmount(() => {
	resizeObserver?.disconnect?.();
});

/**
 * 组件实例就是 nav 的对外契约（外层 `links.nav` 存的就是它）。
 *
 * `textBox` / `pressing` 不是控件能力而是**DOM/拖拽簿记**：外层 `YMFileBrowser`
 * 的拖拽流程要判断「是否正在改名（文本框挂在行上）」并清掉待定的按下令牌，
 * 所以按句柄暴露出去，元素上不再挂。
 */
defineExpose({
	load,
	update,
	resize,
	updateHeadAndFoot,
	select,
	unselect,
	selectRelative,
	scrollToSelection,
	getSelections,
	rename,
	cancelRenaming,
	clear,
	el,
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
:global(:where(.file-nav-pane)) {
	position: absolute;
	width: 18%;
	height: 100%;
	overflow-x: hidden;
	overflow-y: auto;
	border-right: var(--nav-bar-border);
}

:global(:where(.file-nav-item)) {
	display: block;
	height: 20px;
	line-height: 20px;
	overflow: hidden;
	white-space: pre;
	text-overflow: ellipsis;
}

:global(:where(.file-nav-item:hover)) {
	background-color: var(--list-item-background-hover);
}

:global(:where(.file-nav-item.drop-target)) {
	background-color: var(--drop-target-background);
}

:global(:where(.file-nav-pane:focus > .file-nav-item.selected)) {
	color: var(--ym-color-contrast);
	background-color: var(--selected-background);
}

:global(:where(.file-nav-pane:not(:focus) > .file-nav-item.selected)) {
	background-color: var(--selected-background-blur);
}

:global(:where(.file-nav-icon)) {
	display: inline-block;
	vertical-align: top;
	margin: 2px 2px 2px 0;
	width: 16px;
	height: 16px;
}

:global(:where(:focus > .selected > .file-nav-icon.icon-folder)) {
	background-color: var(--ym-color-contrast);
}

:global(:where(.file-nav-icon.icon-folder)) {
	background-color: var(--folder-icon-color);
	-webkit-mask-image: url(../../../Images/folder_folded.png?no-inline);
	mask-image: url(../../../Images/folder_folded.png?no-inline);
	-webkit-mask-size: 100%;
	mask-size: 100%;
}

:global(:where(.file-nav-icon.icon-folder.expanded)) {
	background-color: var(--folder-icon-color);
	-webkit-mask-image: url(../../../Images/folder_expanded.png?no-inline);
	mask-image: url(../../../Images/folder_expanded.png?no-inline);
	-webkit-mask-size: 100%;
	mask-size: 100%;
}

:global(:where(.file-nav-text-box)) {
	display: inline-block;
	position: absolute;
	text-indent: 0;
	border-color: var(--input-border-color) !important;
}

:global(:where(.file-nav-text-box-input)) {
	position: static;
	padding: 2px;
	text-align: inherit;
	vertical-align: top;
	color: var(--text-color-rename);
}
</style>
