<template>
	<YMFileBrowser
		ref="ym"
		:id="props.id"
		:menu-popup="menuPopup"
		:directory-api="directoryApi"
		:file-system-api="fileSystemApi"
		:path-util="pathUtil"
		:localize="localize"
		:file-classes="fileClasses"
		:menu-state="menuState"
		:create-text-box="createTextBox"
		:data-api="dataApi"
		:window-api="windowApi"
		:gl-api="glApi"
		:clipboard-api="clipboardApi"
		:reference-api="referenceApi"
		:editor-api="editorApi"
		:set-icon-clip="setIconClipAdapter"
		:on-browser-mount="onBrowserMount"
		:on-selector-mount="onSelectorMount"
	/>
</template>

<script setup lang="ts">
import {
	computed,
	defineComponent,
	h,
	nextTick,
	onMounted,
	ref,
	render as renderVNode,
	watch
} from 'vue';
import {
	YMFileBrowser,
	setElementApi,
	type MenuItem,
	type MenuOptions,
	type TextBoxApi
} from '@yami/ui-kit';
import TextBox from '@app/components/common/TextBox.vue';
import { Menu } from '@app/components/menu-list.ts';
import { Data } from '@app/data/data-object.ts';
import { getWindowStore } from '@app/stores/window';
import { GL } from '@app/engine/webgl/webgl-init.ts';
import { Reference } from '@app/log/related-references.ts';
import { Editor } from '@app/services/project/editor.ts';
import { Directory } from '@app/file/directory-object.ts';
import { FileItem } from '@app/services/file-system/file-item.ts';
import { File } from '@app/file/file-system-core.ts';
import { FS, FSP } from '@app/services/file-system/fs-bridge.ts';
import { FolderItem } from '@app/services/file-system/file-item.ts';
import { getYamiI18n } from '@app/i18n';

const createTextBox: TextBoxFactory = () => {
	const host = createDetachedElement();
	let control: unknown = null;
	const Bridge = defineComponent({
		setup() {
			return () =>
				h(TextBox, {
					ref: (target: unknown) => {
						control = target;
					}
				});
		}
	});
	renderVNode(h(Bridge), host);
	const root = host.firstElementChild as HTMLElement | null;
	if (!root) return null;
	host.removeChild(root);
	type TextBoxInstance = {
		input?: HTMLInputElement | null;
		read(): string;
		write(value: string): void;
		insert(value: string): void;
		enable(): void;
		disable(): void;
		focus(): void;
		getFocus(mode: string | null): HTMLInputElement;
		setPlaceholder(value: string): void;
		setMaxLength(length: number): void;
		fitContent(): void;
		deleteInputContent(): void;
		addCloseButton(): void;
		addKeydownFilter(): void;
		on(
			type: string,
			listener: (event: Event) => void,
			options?: boolean | AddEventListenerOptions
		): void;
	};
	let pendingMaxLength: number | null = null;
	let appliedMaxLength = false;
	const instance = (): TextBoxInstance | null => {
		const current = control as TextBoxInstance | null;
		if (current && pendingMaxLength !== null && !appliedMaxLength) {
			appliedMaxLength = true;
			current.setMaxLength(pendingMaxLength);
		}
		return current;
	};
	const api = {
		get input() {
			return instance()?.input ?? undefined;
		},
		lastText: '',
		hiddenNodes: [],
		read: () => instance()?.read() ?? '',
		write: (value: unknown) => instance()?.write(String(value ?? '')),
		insert: (value: unknown) => instance()?.insert(String(value ?? '')),
		enable: () => instance()?.enable(),
		disable: () => instance()?.disable(),
		focus: () => instance()?.focus(),
		getFocus: (mode: unknown) => instance()?.getFocus((mode as string | null) ?? null),
		setPlaceholder: (value: unknown) => instance()?.setPlaceholder(String(value ?? '')),
		setMaxLength: (length: unknown) => {
			pendingMaxLength = Number(length);
			instance()?.setMaxLength(pendingMaxLength);
		},
		fitContent: () => instance()?.fitContent(),
		deleteInputContent: () => instance()?.deleteInputContent(),
		addCloseButton: () => instance()?.addCloseButton(),
		addKeydownFilter: () => instance()?.addKeydownFilter(),
		on: (
			type: string,
			listener: (event: Event) => void,
			options?: boolean | AddEventListenerOptions
		) => instance()?.on(type, listener, options)
	} as unknown as TextBoxApi;
	setElementApi(root, api);
	return root;
};
import { createDetachedElement } from '@app/utils/dom';
import { Path } from '@app/utils/config';
import type {
	ClipboardHost,
	DataHost,
	DirectoryWriteHost,
	EditorHost,
	FileClassesHost,
	FileNode,
	FileNodeStats,
	FileSystemHost,
	GlHost,
	IconClipHost,
	LocalizeHost,
	PathHost,
	ReferenceHost,
	TextBoxFactory,
	WindowHost
} from '@yami/ui-kit';
import { setIconClip } from '@app/utils/icon-clip';
import { getBrowserStore, type FileBrowserInstance } from '@app/stores/browser.ts';
import { getSelectorStore, type SelectorInstance } from '@app/stores/selector.ts';
import { GlobalClipboard } from '@app/utils/clipboard';
import { useToastService } from '@app/composables/useToastService';

interface Props {
	id?: string;
	bridge?: 'browser' | 'selector';
}

const props = withDefaults(defineProps<Props>(), { id: '' });

const Clipboard = GlobalClipboard;
const toast = useToastService();

const menuPopup = (options: MenuOptions, items: MenuItem[]) => Menu.popup(options, items);
/**
 * 编辑器侧的宿主编排层：ui-kit 按 `FileNode` 契约驱动，编辑器自己的目录类是
 * `FileItem` / `FolderItem`。跨边界的身份转换集中在这几个对象里（`as` 都落在这里），
 * 组件与 store 两侧都不再各自做断言。
 */
const directoryApi: DirectoryWriteHost = {
	// 编辑器目录模型是 `FileItem` / `FolderItem`；ui-kit 按 `FileNode` 视图驱动，转换集中在本对象
	sortFiles: (dir: FileNode[]) =>
		Directory.sortFiles?.(dir as unknown as Array<FileItem | FolderItem>),
	getFolder: (path: string) =>
		(Directory.getFolder?.(path) ?? null) as unknown as FileNode | null,
	update: async (): Promise<boolean> => Boolean(await Directory.update()),
	deleteFiles: async (files: FileNode[]) => {
		try {
			await Directory.deleteFiles(files as unknown as Array<FileItem | FolderItem>);
		} catch (e) {
			toast.show(String(e), 'error');
		}
	},
	moveFiles: async (path: string, dir: FileNode[]) => {
		try {
			await Directory.moveFiles(path, dir as unknown as Array<FileItem | FolderItem>);
		} catch (e) {
			toast.show(String(e), 'error');
		}
	},
	copyFiles: async (path: string, dir: FileNode[], prefix?: string) => {
		try {
			await Directory.copyFiles(path, dir as unknown as Array<FileItem | FolderItem>, prefix);
		} catch (e) {
			toast.show(String(e), 'error');
		}
	},
	saveFiles: async (files: FileNode[]) => {
		try {
			await Directory.saveFiles(files as unknown as Array<FileItem | FolderItem>);
		} catch (e) {
			toast.show(String(e), 'error');
		}
	},
	readdir: async (paths: string[]) => (await Directory.readdir(paths)) as unknown as FileNode[],
	// 目录条目数组在 ui-kit 是 `FileNode[]`、在编辑器是 `(FileItem|FolderItem)[]`，跨边界只做形状转换
	searchFiles: (filters, keyword, items: FileNode[], out: FileNode[]) =>
		Directory.searchFiles(
			filters,
			keyword,
			items as unknown as Array<FileItem | FolderItem>,
			out as unknown as Array<FileItem | FolderItem>
		),
	existFiles: (path: string, dir: FileNode[]) =>
		Directory.existFiles(path, dir as unknown as Array<{ name: string }>),
	rename: (oldPath: string, newPath: string) => {
		return Promise.resolve()
			.then(() => FSP.rename(oldPath, newPath))
			.catch((e) => toast.show(String(e), 'error'));
	},
	existsSync: (p: string) => FS.existsSync(p),
	get assets() {
		return Directory.assets as unknown as FileNode | null;
	},
	get inoMap() {
		return Directory.inoMap;
	}
};
const fileSystemApi: FileSystemHost = {
	path: (p: string) => File.path!(p),
	route: (p: string) => File.route?.(p) ?? p,
	getPath: (guid: string) => File.getPath?.(guid) ?? '',
	getFileName: (dir: string, name: string, ext?: string) =>
		File.getFileName?.(dir, name, ext) ?? { path: '', route: '' },
	getImageResolution: (p: string) =>
		File.getImageResolution?.(p) ?? Promise.resolve({ width: 0, height: 0 }),
	showInExplorer: (p: string) => {
		File.showInExplorer?.(p);
	},
	// 编辑器对话框参数是更宽的联合类型，这里按契约形状收口后交给它
	showOpenDialog: (options: Parameters<FileSystemHost['showOpenDialog']>[0]) =>
		(File.showOpenDialog?.(options) as Promise<{ filePaths: string[] }> | undefined) ??
		Promise.resolve({ filePaths: [] }),
	showSaveDialog: (options: Parameters<FileSystemHost['showSaveDialog']>[0]) =>
		(File.showSaveDialog?.(options) as Promise<{ filePath?: string }> | undefined) ??
		Promise.resolve({}),
	mkdir: (p: string, options?: { recursive?: boolean }) => FSP.mkdir(p, options),
	rename: (src: string, dst: string) => FSP.rename(src, dst),
	copyFile: (src: string, dst: string) => FSP.copyFile(src, dst),
	// body 传 `FolderItem?.bigint`（布尔或 `{ bigint }`），这里统一成 fs 的 options 形状
	stat: (p: string, options?: boolean | { bigint?: boolean }) =>
		FSP.stat(
			p,
			typeof options === 'boolean' ? { bigint: options } : options
		) as unknown as Promise<FileNodeStats>,
	existsSync: (p: string) => FS.existsSync(p),
	addOversizeImagePaths: (p: string) => FileItem.addOversizeImagePaths?.(p)
};
const pathUtil: PathHost = {
	dirname: (p: string) => Path.dirname(p),
	normalize: (p: string) => Path.normalize(p),
	slash: (p: string) => Path.slash(p),
	extname: (p: string) => Path.extname(p),
	basename: (p: string, ext?: string) => Path.basename(p, ext),
	resolve: (...paths: string[]) => Path.resolve(...paths)
};
const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
const localize: LocalizeHost = {
	createGetter: (key: string) => (sub: string) => t(key + '.' + sub)
};
const fileClasses: FileClassesHost = { FileItem, FolderItem };
const menuState = () => Menu.state;
const dataApi: DataHost = {
	get manifest() {
		// 编辑器的 FileMeta 比 ui-kit 的 FileNodeMeta 多字段（mtimeMs 宽度已对齐，其余是编辑器自有）
		return Data.manifest as unknown as DataHost['manifest'];
	}
};
const windowApi: WindowHost = {
	confirm: (
		options: { message?: string; close?: () => void },
		items: Array<{ label?: string; click?: () => void }>
	) => getWindowStore().confirm(options, items),
	getTopWindow: () => getWindowStore().getTopWindow() ?? null
};
const glApi: GlHost = { maxTexSize: GL.maxTexSize };
const clipboardApi: ClipboardHost = {
	write: (type: string, data: unknown) => Clipboard?.write?.(type, data),
	read: (type: string) => Clipboard?.read?.(type) ?? null
};
const referenceApi: ReferenceHost = {
	findRelated: (guid: string) => Reference.findRelated?.(guid),
	// ui-kit 只透传列表原样（`FileRelatedList = unknown`），形状由编辑器的 related-references 决定
	openList: (list) => Reference.openList?.(list as Array<{ type: string; text: string }>),
	openRelated: (guid: string) => Reference.openRelated?.(guid)
};
const editorApi: EditorHost = { config: { dialogs: Editor.config?.dialogs ?? {} } };
const setIconClipAdapter: IconClipHost = (
	icon: HTMLElement,
	path: string,
	cx: number,
	cy: number,
	cw: number,
	ch: number
) => setIconClip(icon, path, cx, cy, cw, ch);

const onBrowserMount = (): void => getBrowserStore().initialize();
const onSelectorMount = (): void => getSelectorStore().initialize();

/** ui-kit `YMFileBrowser` 的实例类型（`defineExpose` 出来的那套成员） */
type YmFileBrowserInstance = InstanceType<typeof YMFileBrowser>;

const ym = ref<YmFileBrowserInstance | null>(null);

const el = computed<HTMLElement | null>(() => ym.value?.el ?? null);
const update = (): void => ym.value?.update();
const searchFiles = (kw: RegExp | string): void => ym.value?.searchFiles(kw);
const backToParentFolder = (): boolean => ym.value?.backToParentFolder() ?? false;

defineExpose({ update, searchFiles, backToParentFolder, el });

/**
 * 把 **组件实例**（而不是根元素）交给 store。
 *
 * 迁移前注册的是 `ym.value.el` 这个 `.file-browser` 元素，方法由 `attachApi` 挂在元素上；
 * 现在 store 读的是实例的 `defineExpose`（`nav` / `body` / `links` / `close` …），
 * 需要 DOM 时统一走 `instance.el`。
 */
const registerNode = (instance: YmFileBrowserInstance | null): void => {
	const selector = getSelectorStore();
	if (!instance) {
		if (props.bridge === 'selector') selector.setComponent(null);
		else getBrowserStore().setComponent(null);
		return;
	}
	if (props.bridge === 'selector') {
		const selectorNode = instance as SelectorInstance;
		selector.setComponent(selectorNode);
		selectorNode.open = (target: unknown, allowNone = true) =>
			selector.open(
				target as { read(): string; filter?: string; input?(value?: unknown): void },
				allowNone
			);
		return;
	}
	const browserNode = instance as FileBrowserInstance;
	getBrowserStore().setComponent(browserNode);
	browserNode.open = (target: unknown, allowNone = true) =>
		selector.open(
			target as { read(): string; filter?: string; input?(value?: unknown): void },
			allowNone
		);
};

// 实例在挂载后才出现（模板 ref），所以按实例本身 watch，而不是按它的 `el`
watch(ym, (instance) => {
	registerNode(instance);
});

onMounted(() => {
	void nextTick(() => {
		void nextTick(() => {
			registerNode(ym.value);
		});
	});
});
</script>
