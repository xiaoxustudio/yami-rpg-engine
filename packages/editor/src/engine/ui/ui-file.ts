import { UI } from './ui-singleton.ts';
import { rebindUiList, rebindUiNodes } from './ui-initialize.ts';
import { updateListHead } from './ui-list.ts';
import type { UIShape, UIContextShape, UINodeShape } from './ui-singleton.ts';
import { UIEngine } from './ui-engine.ts';
import { GL } from '@app/engine/webgl/webgl-init.ts';
import { Data } from '@app/data/data-object.ts';
import { Particle } from '@app/particle/particle-window.ts';
import { getUIStore } from '@app/stores/ui';
import { clear, hide, rect, show, write } from '@app/utils/element-utils.ts';
import { Layout } from '@app/engine/layout/layout.ts';
import { Window } from '@app/tools/window-object.ts';
import { History } from '@app/tools/history.ts';
import { uiElClasses } from '@app/engine/ui/element-classes.ts';
import { UndoManager } from '@app/tools/undo-manager.ts';
import { Inspector } from '@app/inspector/inspector.ts';
import { TreeList } from '@app/components/tree-list.ts';

/** 页面是否已真正挂载（detached 的旧节点不算）。 */
const isUiPageReady = (ui: UIShape): boolean =>
	Boolean(ui.screen?.isConnected && ui.list?.element?.isConnected);

const openAttempts = new WeakMap<object, number>();

/** 页面刚挂载时尺寸可能还是 0：等 screen 有实际宽度后再 resize，否则 GL 尺寸为 0、画面空白。 */
const scheduleResizeWhenMeasured = function (ui: UIShape, attempts = 0): void {
	if (getUIStore().state !== 'open') return;
	const screen = ui.screen;
	if (!screen?.isConnected) return;
	// marquee 是 resize 的目标（写宽高）；页面未挂载时它是 null，继续等下一帧
	if (!ui.marquee?.isConnected) {
		if (attempts >= 60) return;
		requestAnimationFrame(() => scheduleResizeWhenMeasured(ui, attempts + 1));
		return;
	}
	// 用 rect 量尺寸，避免新增 clientWidth/clientHeight 读点（dom-measure-reads 棘轮）
	const box = rect(screen);
	if (box.width !== 0 && box.height !== 0) {
		ui.resize!();
		UIEngine.requestRendering!.call(ui);
		ui.updateHead?.();
		updateListHead();
		return;
	}
	if (attempts >= 60) return;
	requestAnimationFrame(() => scheduleResizeWhenMeasured(ui, attempts + 1));
};

/** 等 UI 页挂载后再打开文件（每帧重试，最多 120 帧≈2s，避免无限等待）。 */
const scheduleOpenWhenReady = function (ui: UIShape, context: UIContextShape): void {
	const attempts = openAttempts.get(context) ?? 0;
	if (attempts >= 120) {
		console.warn('[ui] open: UI page not mounted after retries:', context.meta?.path);
		openAttempts.delete(context);
		return;
	}
	openAttempts.set(context, attempts + 1);
	requestAnimationFrame(() => {
		if (ui.context === context && ui.nodes !== null) {
			openAttempts.delete(context);
			return;
		}
		ui.open!(context);
	});
};

const open = function (this: UIShape, context: UIContextShape) {
	// 上一次打开可能失败在半路（例如页面未挂载导致 resize 抛错）：此时 context 已写入，
	// 但 nodes 还是 null。只有「同一个 context 且已经加载出节点」才算已打开。
	if (this.context === context && this.nodes !== null) {
		return;
	}
	this.save!();
	this.close!();

	Particle.Element.stage = this;

	const { meta } = context;
	if (!context.ui) {
		context.ui = Data.ui[meta.guid];
	}
	if (context.ui) {
		// 页面懒挂载：screen/list 可能还没挂上（或还是上一份 detached 节点），
		// 此时开文件会得到空列表/空画面。先 rebind，未就绪就等下一帧再试。
		rebindUiNodes.call(this);
		if (!isUiPageReady(this)) {
			scheduleOpenWhenReady(this, context);
			return;
		}
		getUIStore().state = 'open';
		this.context = context;
		this.meta = meta;
		getUIStore().meta = meta;
		show(this.body);
		// 画布可能还留在上一个页面（切页时会被移走）：确保它在 UI body 里，否则渲染到 detached canvas
		const body = this.body;
		if (body && GL.canvas.parentNode !== body) {
			body.insertBefore(GL.canvas, body.firstChild);
		}
		try {
			this.load!(context);
			this.resize!();
			UIEngine.requestRendering!.call(this);
			scheduleResizeWhenMeasured(this);
			requestAnimationFrame(() => {
				if (getUIStore().state !== 'open') return;
				this.updateHead?.();
				updateListHead();
			});
			if (import.meta.env.DEV) {
				console.warn('[ui] opened', {
					path: meta.path,
					nodes: this.nodes?.length ?? 0,
					rootChildren:
						(this.root as { children?: unknown[] } | null)?.children?.length ?? 0,
					gl: [GL.width, GL.height],
					body: Boolean(this.body?.isConnected),
					screen: Boolean(this.screen?.isConnected),
					scale: this.scale
				});
			}
		} catch (error) {
			// 失败时回滚状态，避免留下「state=open、nodes=null」的半开状态让后续切页签永远空
			console.warn('[ui] load failed:', error);
			getUIStore().state = 'closed';
			this.context = null;
			this.meta = null;
			getUIStore().meta = null;
			this.nodes = null;
		}
	} else {
		Layout.manager.switch('directory');
		Window.confirm!(
			{
				message: `Failed to read file: ${meta.path}`
			},
			[
				{
					label: 'Confirm'
				}
			]
		);
	}
};

const load = function (this: UIShape, context: UIContextShape) {
	const firstLoad = !context.editor;
	if (firstLoad) {
		context.editor = {
			target: null,
			root: new uiElClasses.Root!(),
			history: new History(100),
			centerX: context.ui!.width / 2,
			centerY: context.ui!.height / 2
		};
	}
	const { ui, editor } = context;

	getUIStore().width = ui!.width;
	getUIStore().height = ui!.height;
	this.nodes = ui!.nodes;
	this.nodes = getUIStore().nodes = this.nodes;

	this.root = editor!.root;
	this.history = editor!.history;
	getUIStore().root = this.root;
	getUIStore().history = this.history;
	this.centerX = editor!.centerX;
	this.centerY = editor!.centerY;

	if (firstLoad) {
		const nodes = this.nodes!;
		const length = nodes.length;
		for (let i = 0; i < length; i++) {
			this.loadElement!(nodes[i], this.root!);
		}
	} else {
		this.updateAllReferences!();
	}

	// 页面可能晚于引擎初始化挂载：这里再确保一次列表绑定（含 bind/updateHead/page·head 配置）
	rebindUiList.call(this);
	this.list.bind?.(() => getUIStore().nodes);
	this.list.update?.();

	this.setTarget!(editor!.target);

	if (this.context!.fontChanged) {
		this.updateElementFont!();
	}

	if (this.context!.languageChanged) {
		this.updateElementLanguage!();
	}

	if (this.context!.scalingChanged) {
		this.updateElementTextScaling!();
	}

	UndoManager.setActive!(UI);
};

const save = function (this: UIShape) {
	if (getUIStore().state === 'open') {
		const context = this.context!;
		const ui = context.ui!;
		const editor = context.editor!;

		ui.width = getUIStore().width!;
		ui.height = getUIStore().height!;
		ui.nodes = this.nodes!;

		editor.target = getUIStore().target;
		editor.root = this.root;
		editor.history = this.history!;
		editor.centerX = this.centerX;
		editor.centerY = this.centerY;
	}
};

const close = function (this: UIShape) {
	if (getUIStore().state !== 'closed') {
		this.screen?.blur?.();
		if (Inspector.type === 'fileUI') {
			Inspector.close!();
		}
		this.setTarget!(null);
		getUIStore().state = 'closed';
		this.context = null;
		this.meta = null;
		getUIStore().meta = null;
		this.nodes = null;
		this.history = null;
		this.root = null;
		write(this.searcher, '');
		// 清列表要经句柄（元素只作 DOM）：`clear()` 同时清行缓存，`clear(element)` 只清 DOM，
		// 会让句柄以为行还在，重开文件时 update 跳过渲染 → 切回 tab 列表为空。
		if (this.list?.clear) this.list.clear();
		else clear(this.list?.element ?? null);
		hide(this.body);
		UIEngine.stopRendering!.call(this);
		UndoManager.setActive!(null);
	}
};

const destroy = function (this: UIShape, context: UIContextShape) {
	if (!context.editor) return;
	if (this.context === context) {
		this.save!();
		this.close!();
	}
	context.editor.root!.destroy();
	TreeList.deleteCaches!(context.ui!.nodes as Parameters<typeof TreeList.deleteCaches>[0]);
};

const copy = function (this: UIShape) {
	if (getUIStore().state === 'open' && getUIStore().target !== null) {
		this.list.copy(getUIStore().target);
	}
};

const paste = function (this: UIShape, x?: number, y?: number) {
	if (getUIStore().state === 'open' && this.dragging === null) {
		if (x === undefined) {
			x = this.centerX;
			y = this.centerY;
		}
		this.list.paste(null, (data: { transform: { x: number; y: number } }) => {
			const { transform } = data;
			transform.x = Math.round(x!);
			transform.x = 0;
			transform.y = Math.round(y!);
			transform.y = 0;
		});
	}
};

const duplicate = function (this: UIShape) {
	if (getUIStore().target) {
		this.list.duplicate(getUIStore().target);
	}
};

const create = function (this: UIShape, kind: string, x: number, y: number) {
	const map = this.inspectorTypeMap;
	const key = map[kind];
	const editor = Inspector[key];
	const node = editor.create();
	node.transform.x = x;
	node.transform.y = y;
	this.list.addNodeTo(node);
};

const createPrefab = function (
	this: UIShape,
	prefab: {
		name: string;
		presetId: string;
		transform: { x: number; y: number; [k: string]: unknown };
		[k: string]: unknown;
	},
	parent: UINodeShape | null,
	x?: number,
	y?: number
) {
	const reference = Inspector.uiReference.create!();
	reference.name = prefab.name;
	reference.prefabId = prefab.presetId;
	reference.synchronous = true;
	reference.transform = { ...prefab.transform };
	if (typeof x === 'number') {
		reference.transform.x = x;
		reference.transform.x2 = 0;
	}
	if (typeof y === 'number') {
		reference.transform.y = y;
		reference.transform.y2 = 0;
	}
	this.list.addNodeTo(reference, parent);
};

const createShortcut = function (this: UIShape, item: UINodeShape) {
	const reference = Inspector.uiReference.create!();
	reference.name = this.list.generateUniqueName(item);
	reference.prefabId = item.presetId;
	reference.synchronous = true;
	reference.transform = { ...item.transform };
	const index = item.parent!.children.indexOf(item);
	const next = item.parent!.children[index + 1];
	if (next) {
		this.list.addNodeTo(reference, next, true);
	} else {
		this.list.addNodeTo(reference, item.parent!);
	}
};

const deleteSlot = function (this: UIShape) {
	if (getUIStore().state === 'open' && getUIStore().target !== null && this.dragging === null) {
		this.list.delete(getUIStore().target);
	}
};

const toggle = function (this: UIShape) {
	this.list.toggle(getUIStore().target);
};

const undo = function (this: UIShape) {
	if (getUIStore().state === 'open' && !this.dragging && this.history?.canUndo()) {
		this.history.restore('undo');
		this.marquee.resize();
	}
};

const redo = function (this: UIShape) {
	if (getUIStore().state === 'open' && !this.dragging && this.history?.canRedo()) {
		this.history.restore('redo');
		this.marquee.resize();
	}
};

export const uiFileMembers = {
	open: open,
	load: load,
	save: save,
	close: close,
	destroy: destroy,
	copy: copy,
	paste: paste,
	duplicate: duplicate,
	create: create,
	createPrefab: createPrefab,
	createShortcut: createShortcut,
	delete: deleteSlot,
	toggle: toggle,
	undo: undo,
	redo: redo
};
