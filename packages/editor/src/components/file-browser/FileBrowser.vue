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
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { YMFileBrowser, type MenuItem, type MenuOptions } from '@ui-kit';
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

/** 文件浏览器只要元素（重命名输入框）；能力在 api 上，元素由 pair.root 取 */
const createTextBox = (): HTMLElement => createTextBoxElement().root;
import { Path } from '@app/utils/config';
import { createTextBoxElement } from '@ui-kit';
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
const directoryApi = {
	sortFiles: (dir: Array<FileItem | FolderItem>) => Directory.sortFiles?.(dir),
	getFolder: (path: string) => Directory.getFolder?.(path),
	update: () => Directory.update?.(),
	deleteFiles: (files: Array<FileItem | FolderItem>) => {
		return Promise.resolve()
			.then(() => Directory.deleteFiles?.(files))
			.catch((e) => toast.show(String(e), 'error'));
	},
	moveFiles: (path: string, dir: Array<{ name: string; path: string; children?: unknown[] }>) => {
		return Promise.resolve()
			.then(() => Directory.moveFiles?.(path, dir))
			.catch((e) => toast.show(String(e), 'error'));
	},
	copyFiles: (
		path: string,
		dir: Array<{ name: string; path: string; children?: unknown[] }>,
		prefix?: string
	) => {
		return Promise.resolve()
			.then(() => Directory.copyFiles?.(path, dir, prefix))
			.catch((e) => toast.show(String(e), 'error'));
	},
	saveFiles: (files: Array<FileItem | FolderItem>) => {
		return Promise.resolve()
			.then(() => Directory.saveFiles?.(files))
			.catch((e) => toast.show(String(e), 'error'));
	},
	readdir: (paths: string[]) => Directory.readdir?.(paths),
	searchFiles: (
		filters: string[] | null,
		kw: RegExp,
		directory: string,
		results: Array<FileItem | FolderItem>
	) => Directory.searchFiles?.(filters, kw, directory, results),
	existFiles: (path: string, dir: Array<{ name: string; children?: unknown[] }>) =>
		Directory.existFiles?.(path, dir),
	rename: (oldPath: string, newPath: string) => {
		return Promise.resolve()
			.then(() => FSP.rename(oldPath, newPath))
			.catch((e) => toast.show(String(e), 'error'));
	},
	existsSync: (p: string) => FS.existsSync(p),
	get assets() {
		return Directory.assets;
	},
	get inoMap() {
		return Directory.inoMap;
	}
};
const fileSystemApi = {
	path: (p: string) => File.path!(p),
	route: (p: string) => File.route?.(p),
	getPath: (guid: string) => File.getPath?.(guid),
	getFileName: (dir: string, name: string, ext?: string) => File.getFileName?.(dir, name, ext),
	getImageResolution: (p: string) => File.getImageResolution?.(p),
	showInExplorer: (p: string) => File.showInExplorer?.(p),
	showOpenDialog: (options: unknown) => File.showOpenDialog?.(options),
	showSaveDialog: (options: unknown) => File.showSaveDialog?.(options),
	mkdir: (p: string, options?: { recursive?: boolean; mode?: number }) => FSP.mkdir(p, options),
	rename: (src: string, dst: string) => FSP.rename(src, dst),
	copyFile: (src: string, dst: string) => FSP.copyFile(src, dst),
	stat: (p: string, options?: { bigint?: boolean }) => FSP.stat(p, options),
	addOversizeImagePaths: (p: string) => FileItem.addOversizeImagePaths?.(p)
};
const pathUtil = {
	dirname: (p: string) => Path.dirname(p),
	normalize: (p: string) => Path.normalize(p),
	slash: (p: string) => Path.slash(p),
	extname: (p: string) => Path.extname(p),
	basename: (p: string, ext?: string) => Path.basename(p, ext),
	resolve: (...paths: string[]) => Path.resolve(...paths)
};
const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
const localize = { createGetter: (key: string) => (sub: string) => t(key + '.' + sub) };
const fileClasses = { FileItem, FolderItem };
const menuState = () => Menu.state;
const dataApi = {
	get manifest() {
		return Data.manifest;
	}
};
const windowApi = {
	confirm: (
		options: { message?: string; close?: () => void },
		items: Array<{ label?: string; click?: () => void }>
	) => getWindowStore().confirm(options, items),
	getTopWindow: () => getWindowStore().getTopWindow()
};
const glApi = { maxTexSize: GL.maxTexSize };
const clipboardApi = {
	write: (type: string, data: unknown) => Clipboard?.write?.(type, data),
	read: (type: string) => Clipboard?.read?.(type)
};
const referenceApi = {
	findRelated: (guid: string) => Reference.findRelated?.(guid),
	openList: (
		list: Array<{ type: string; text: string; id?: string; order?: number; count?: number }>
	) => Reference.openList?.(list),
	openRelated: (guid: string) => Reference.openRelated?.(guid)
};
const editorApi = { config: Editor.config };
const setIconClipAdapter = (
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
