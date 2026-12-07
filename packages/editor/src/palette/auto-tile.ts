import { elementDataOf, getListConfig, type TreeListHost } from '@yami/ui-kit';
import { treeListOf } from '@app/components/tree-list.ts';
import { renderDetached } from '@app/utils/dom';
import { getAutoTileHandles, type AutoTileListHandle } from '@app/composables/auto-tile-handles';
import { Window } from '@app/tools/window-object.ts';
import { on, hasClass, read } from '@app/utils/element-utils.ts';
import { ctrl } from '@app/utils/event-accessors';
import { requestFocus } from '@app/directives/focus';
import { File } from '@app/file/file-system-core.ts';
import { Scene } from '@app/scene/scene-window.ts';
import { GUID } from '@app/services/file-system/guid.ts';
import { Menu } from '@app/components/menu-list.ts';
import { TreeList } from '@app/components/tree-list.ts';
import { Data } from '@app/data/data-object.ts';
import { Team } from '@app/data/team-window.ts';
import { Easing } from '@app/data/transition-window.ts';
import { Palette } from './palette.ts';
import { FrameGenerator } from './tile-frame-generator.ts';
import { TileFrame } from './tile-frame-index.ts';
import { SceneShift } from '@app/scene/move-scene.ts';
import { AutoTileEngine } from '@app/engine/palette/auto-tile-engine.ts';
import { getYamiI18n } from '@app/i18n';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});
import { SetQuantity } from '@app/tools/set-number-window.ts';
import { GlobalClipboard } from '@app/utils/clipboard';
import { h } from 'vue';

export type AutoTileNodeData = {
	rule: number;
	frames: number[];
};

export type AutoTileTemplateData = {
	id: string;
	name: string;
	cover: number;
	nodes: AutoTileNodeData[];
};

type AutoTileOpenParams = {
	template: string;
	image: string;
	x: number;
	y: number;
};

type AutoTileListElement = TreeListHost & {
	updateItemName: (item: object) => void;
	updateTextNode: (item: object) => void;
};

interface AutoTileShape {
	canvas: HTMLCanvasElement | null;
	templateList: AutoTileListElement | null;
	/** 节点 / 帧两张普通列表：句柄是**组件实例**（方法只在实例上，DOM 走 `root`） */
	nodeList: AutoTileListHandle | null;
	frameList: AutoTileListHandle | null;
	nodes: AutoTileNodeData[] | null;
	node: AutoTileNodeData | null;
	nodeMaximum: number | null;
	frames: number[] | null;
	frameMaximum: number | null;
	noImage: symbol;
	image: HTMLImageElement | symbol | null;
	templateCounts?: Record<string, number>;

	initialize: () => void;
	open: (params: AutoTileOpenParams) => void;
	create: () => AutoTileOpenParams;
	insertTemplate: (dItem: AutoTileTemplateData | null) => void;
	copyTemplate: (item: AutoTileTemplateData | null) => void;
	pasteTemplate: (dItem?: AutoTileTemplateData | null) => void;
	deleteTemplate: (item: AutoTileTemplateData) => void;
	createTemplateId: () => string;
	createTemplateData: () => AutoTileTemplateData;
	getTemplateById: (id: string) => AutoTileTemplateData | undefined;
	insertNode: (id?: number) => void;
	cutNode: (id?: number) => void;
	copyNode: (id?: number) => void;
	pasteNode: (id?: number) => void;
	deleteNode: (id?: number) => void;
	setNodeQuantity: (count: number) => void;
	createNodeData: () => AutoTileNodeData;
	createNodeItems: (id?: number) => void;
	editFrame: () => void;
	insertFrame: (id?: number) => void;
	cutFrame: (id?: number) => void;
	copyFrame: (id?: number) => void;
	pasteFrame: (id?: number) => void;
	deleteFrame: (id?: number) => void;
	setFrameQuantity: (count: number) => void;
	createFrameItems: (id?: number) => void;
	updateFrameItem: () => void;
	windowClose: (event: Event) => void;
	windowClosed: (_event: Event) => void;
	dprchange: (_event: Event) => void;
	templatesKeydown: (event: KeyboardEvent) => void;
	templatesSelect: (payload: { value?: AutoTileTemplateData }) => void;
	templatesChange: (payload?: unknown) => void;
	templatesPopup: (payload: {
		value?: AutoTileTemplateData | null;
		clientX: number;
		clientY: number;
	}) => void;
	nodesWrite: (payload: { value?: number }) => void;
	nodesPopup: (payload: { value?: number | null; clientX: number; clientY: number }) => void;
	nodesKeydown: (event: KeyboardEvent) => void;
	ruleNeighborInput: () => void;
	framesWrite: (payload: { value?: number }) => void;
	framesPopup: (payload: { value?: number | null; clientX: number; clientY: number }) => void;
	framesKeydown: (event: KeyboardEvent) => void;
	framesDoubleclick: (event: MouseEvent) => void;
	canvasClick: () => void;
	imageInput: (payload?: { value?: unknown }) => void;
	offsetXInput: () => void;
	offsetYInput: () => void;
	confirm: () => void;

	updateCanvas: () => void;
	drawFrame: () => void;
	createFrameData: () => number;
	generateFrames: (id: number, strideX: number, strideY: number, count: number) => void;
	shiftTemplateFrames: (template: AutoTileTemplateData, offsetX: number, offsetY: number) => void;

	templates: AutoTileTemplateData[] | null;
	template: AutoTileTemplateData | null;
	nodeIndex: number | null;
	frameIndex: number | null;
	offsetX: number | null;
	offsetY: number | null;
	imageId: string | null;
	changed: boolean;
}

export const AutoTile = {
	canvas: null,
	templateList: null,
	nodeList: null,
	frameList: null,
	nodes: null,
	node: null,
	nodeMaximum: null,
	frames: null,
	frameMaximum: null,
	noImage: Symbol(),
	image: null
} satisfies Partial<AutoTileShape> as Partial<AutoTileShape> as AutoTileShape;

AutoTile.updateCanvas = AutoTileEngine.updateCanvas;
AutoTile.drawFrame = AutoTileEngine.drawFrame;
AutoTile.createFrameData = AutoTileEngine.createFrameData;
AutoTile.generateFrames = AutoTileEngine.generateFrames;
AutoTile.shiftTemplateFrames = AutoTileEngine.shiftTemplateFrames;

function ensureDomBound(): boolean {
	const handles = getAutoTileHandles();
	if (!handles) return false;
	const canvas = handles.canvas;
	// 模板树仍是元素 API（`YMTreeList` 未迁移）：句柄给的就是它的根元素
	const templateList = treeListOf(handles.templates) as AutoTileListElement | null;
	if (!templateList || !canvas) return false;
	if (AutoTile.templateList === templateList && AutoTile.canvas === canvas) return false;
	AutoTile.canvas = canvas;
	AutoTile.templateList = templateList;
	AutoTile.nodeList = handles.nodes;
	AutoTile.frameList = handles.frames;
	templateList.updateItemName = Team.list_updateItemName as (item: object) => void;
	templateList.updateTextNode = Easing.list_updateTextNode as (item: object) => void;
	return true;
}

function configureLists() {
	AutoTile.nodeMaximum = 64;
	AutoTile.frameMaximum = 256;

	const list = AutoTile.templateList!;
	getListConfig(list).removable = true;
	getListConfig(list).foldable = false;
	getListConfig(list).renamable = true;
	list.bind(() => getAutoTileStore().templates);
	// oxlint-disable-next-line unbound-method
	getListConfig(list).updaters.push(list.updateTextNode as (item: unknown) => void);
}

function registerWindowEvents() {
	const frame = getAutoTileHandles()?.root ?? null;
	if (!frame || !AutoTile.templateList || !AutoTile.nodeList || !AutoTile.frameList) return;
	window.addEventListener('dprchange', AutoTile.dprchange);
	on(frame, 'close', AutoTile.windowClose);
	on(frame, 'closed', AutoTile.windowClosed);
	// 列表的 `on` 在句柄上：模板树是元素（自身 `on` 会顺带开启 record/open 等事件位），
	// 节点 / 帧是组件实例的 `on`（转发给 YMCommonList）。两者都不再按元素反查。
	on(AutoTile.templateList, 'keydown', AutoTile.templatesKeydown);
	// 实例 `on` 按 DOM 语义只声明 `Event`；键鼠字段由处理器自己收窄（与 addEventListener 一致）
	AutoTile.nodeList.on('keydown', AutoTile.nodesKeydown as (event: Event) => void);
	AutoTile.frameList.on('keydown', AutoTile.framesKeydown as (event: Event) => void);
	AutoTile.frameList.on('doubleclick', AutoTile.framesDoubleclick as (event: Event) => void);
}

AutoTile.initialize = function (this: typeof AutoTile) {
	if (ensureDomBound()) {
		configureLists();
		registerWindowEvents();
	}
};

AutoTile.open = function (this: typeof AutoTile, { template, image, x, y }: AutoTileOpenParams) {
	if (ensureDomBound()) {
		configureLists();
		registerWindowEvents();
	}
	Window.open!('autoTile');
	getAutoTileStore().templates = deepClone(Data.autotiles);
	getAutoTileStore().nodeIndex = 0;
	getAutoTileStore().frameIndex = 0;
	getAutoTileStore().imageId = image;
	getAutoTileStore().offsetX = x;
	getAutoTileStore().offsetY = y;
	getAutoTileStore().changed = false;
	this.updateCanvas();
	this.templateList!.update();
	this.templateList!.select(this.getTemplateById(template) ?? getAutoTileStore().templates[0]);
	this.templateList!.scrollToSelection();
	requestFocus('autoTile-image');
};

AutoTile.create = function (this: typeof AutoTile) {
	return {
		template: Data.autotiles[0].id,
		image: '',
		x: 0,
		y: 0
	};
};

AutoTile.insertTemplate = function (this: typeof AutoTile, dItem: AutoTileTemplateData | null) {
	this.templateList!.addNodeTo(this.createTemplateData(), dItem);
};

AutoTile.copyTemplate = function (this: typeof AutoTile, item: AutoTileTemplateData | null) {
	if (item) {
		GlobalClipboard.write('yami.ruletile.template', item);
	}
};

AutoTile.pasteTemplate = function (this: typeof AutoTile, dItem?: AutoTileTemplateData | null) {
	const copy = GlobalClipboard.read('yami.ruletile.template');
	if (copy) {
		copy.name += ' - Copy';
		copy.id = this.createTemplateId();
		this.templateList!.addNodeTo(copy, dItem);
	}
};

AutoTile.deleteTemplate = function (this: typeof AutoTile, item: AutoTileTemplateData) {
	const items = getAutoTileStore().templates;
	if (items.length > 1) {
		const get = (key: string) => t('confirmation.' + key);
		Window.confirm!(
			{
				message: t('confirmation.deleteSingleFile', { filename: item.name })
			},
			[
				{
					label: get('yes'),
					click: () => {
						const index = items.indexOf(item);
						this.templateList!.deleteNode(item);
						const last = items.length - 1;
						const target = items[Math.min(index, last)];
						this.templateList!.select(target);
					}
				},
				{
					label: get('no')
				}
			]
		);
	}
};

AutoTile.createTemplateId = function (this: typeof AutoTile) {
	let id;
	do {
		id = GUID.generate64bit();
	} while (this.getTemplateById(id));
	return id;
};

AutoTile.createTemplateData = function (this: typeof AutoTile) {
	return {
		id: this.createTemplateId(),
		name: '',
		cover: 0,
		nodes: [this.createNodeData()]
	};
};

AutoTile.getTemplateById = function (this: typeof AutoTile, id: string) {
	const { templates } = getAutoTileStore();
	if (!templates) return undefined;
	const { length } = templates;
	for (let i = 0; i < length; i++) {
		if (templates[i].id === id) {
			return templates[i];
		}
	}
	return undefined;
};

AutoTile.insertNode = function (this: typeof AutoTile, id = getAutoTileStore().nodeIndex) {
	const nodes = this.nodes!;
	if (id <= nodes.length) {
		nodes.splice(id, 0, this.createNodeData());
		if (getAutoTileStore().template.cover >= id) {
			getAutoTileStore().template.cover += 1;
		}
		this.createNodeItems(id);
		getAutoTileStore().changed = true;
	}
};

AutoTile.cutNode = function (this: typeof AutoTile, id = getAutoTileStore().nodeIndex) {
	if (this.nodes!.length > 1) {
		this.copyNode(id);
		this.deleteNode(id);
	}
};

AutoTile.copyNode = function (this: typeof AutoTile, id = getAutoTileStore().nodeIndex) {
	const nodes = this.nodes!;
	if (id < nodes.length) {
		GlobalClipboard.write('yami.ruletile.node', nodes[id]);
	}
};

AutoTile.pasteNode = function (this: typeof AutoTile, id = this.nodes!.length) {
	const copy = GlobalClipboard.read('yami.ruletile.node');
	const nodes = this.nodes!;
	if (copy && id <= nodes.length) {
		nodes.splice(id, 0, copy);
		this.createNodeItems(id);
		getAutoTileStore().changed = true;
	}
};

AutoTile.deleteNode = function (this: typeof AutoTile, id = getAutoTileStore().nodeIndex) {
	const nodes = this.nodes!;
	if (id < nodes.length && nodes.length > 1) {
		nodes.splice(id, 1);
		if (getAutoTileStore().template.cover >= id) {
			if (getAutoTileStore().template.cover === id) {
				getAutoTileStore().template.cover = 0;
			} else {
				getAutoTileStore().template.cover -= 1;
			}
		}
		this.createNodeItems();
		getAutoTileStore().changed = true;
	}
};

AutoTile.setNodeQuantity = function (this: typeof AutoTile, count: number) {
	const nodes = this.nodes!;
	const length = nodes.length;
	if (length !== count) {
		nodes.length = count;
		if (length < count) {
			for (let i = length; i < count; i++) {
				nodes[i] = this.createNodeData();
			}
		}
		if (getAutoTileStore().template.cover >= count) {
			getAutoTileStore().template.cover = 0;
		}
		this.createNodeItems();
		getAutoTileStore().changed = true;
	}
};

AutoTile.createNodeData = function (this: typeof AutoTile) {
	return {
		rule: 0,
		frames: [this.createFrameData()]
	};
};

AutoTile.createNodeItems = function (this: typeof AutoTile, id = getAutoTileStore().nodeIndex) {
	// `reload()` 只负责清空槽位并返回宿主元素；`appendElement` / `update` / `write` 是**实例**方法，
	// 不能拿 `reload()` 的返回值当列表句柄用（元素上已经没有这些方法了）。
	const list = this.nodeList!;
	list.reload();
	const cover = getAutoTileStore().template.cover;
	const nodes = this.nodes!;
	const length = nodes.length;
	const digits = computeIndexDigits(length);
	for (let i = 0; i < length; i++) {
		const index = i.toString().padStart(digits, '0');
		const element = renderDetached(
			h(
				'div',
				{ class: 'common-item', '.dataValue': i },
				`#${index}${i === cover ? ' !' : ''}`
			)
		);
		list.appendElement(element);
	}
	list.update();
	list.write(Math.min(id, length - 1));
};

AutoTile.editFrame = function (this: typeof AutoTile) {
	if (this.image instanceof Image) {
		TileFrame.open!();
	}
};

AutoTile.insertFrame = function (this: typeof AutoTile, id = getAutoTileStore().frameIndex) {
	const frames = this.frames!;
	if (id <= frames.length) {
		frames.splice(id, 0, this.createFrameData());
		this.createFrameItems(id);
		getAutoTileStore().changed = true;
	}
};

AutoTile.cutFrame = function (this: typeof AutoTile, id = getAutoTileStore().frameIndex) {
	if (this.frames!.length > 1) {
		this.copyFrame(id);
		this.deleteFrame(id);
	}
};

AutoTile.copyFrame = function (this: typeof AutoTile, id = getAutoTileStore().frameIndex) {
	const frames = this.frames!;
	if (id < frames.length) {
		GlobalClipboard.write('yami.ruletile.frame', {
			frame: frames[id]
		});
	}
};

AutoTile.pasteFrame = function (this: typeof AutoTile, id = this.frames!.length) {
	const copy = GlobalClipboard.read('yami.ruletile.frame');
	const frames = this.frames!;
	if (copy && id <= frames.length) {
		frames.splice(id, 0, copy.frame);
		this.createFrameItems(id);
		getAutoTileStore().changed = true;
	}
};

AutoTile.deleteFrame = function (this: typeof AutoTile, id = getAutoTileStore().frameIndex) {
	const frames = this.frames!;
	if (id < frames.length && frames.length > 1) {
		frames.splice(id, 1);
		this.createFrameItems();
		getAutoTileStore().changed = true;
	}
};

AutoTile.setFrameQuantity = function (this: typeof AutoTile, count: number) {
	const frames = this.frames!;
	const length = frames.length;
	if (length !== count) {
		frames.length = count;
		if (length < count) {
			for (let i = length; i < count; i++) {
				frames[i] = this.createFrameData();
			}
		}
		this.createFrameItems();
		getAutoTileStore().changed = true;
	}
};

AutoTile.createFrameItems = function (this: typeof AutoTile, id = getAutoTileStore().frameIndex) {
	// 同上：句柄是实例，`reload()` 的返回值只是宿主元素
	const list = this.frameList!;
	list.reload();
	const frames = this.frames!;
	const length = frames.length;
	const digits = computeIndexDigits(length);
	for (let i = 0; i < length; i++) {
		const frame = frames[i];
		const x = frame & 0xff;
		const y = frame >> 8;
		const index = i.toString().padStart(digits, '0');
		const element = renderDetached(
			h('div', { class: 'common-item', '.dataValue': i }, `#${index}: ${x},${y}`)
		);
		list.appendElement(element);
	}
	list.update();
	list.write(Math.min(id, frames.length - 1));
};

AutoTile.updateFrameItem = function (this: typeof AutoTile) {
	const frames = this.frames!;
	const index = getAutoTileStore().frameIndex;
	const length = frames.length;
	const frame = frames[index];
	const prefix = padZero(index, length);
	const x = frame & 0xff;
	const y = frame >> 8;
	// 行元素数据只能从**宿主元素**读：句柄是组件实例，元素在 `root` 上。
	// `selection` 由外部写进元素数据（ui-kit 自身不维护），取不到就不写，避免把
	// 「列表刚重建 / 尚未写入」升级成 `reading 'textContent' of undefined`。
	const root = this.frameList!.root;
	const selection = root ? elementDataOf<{ selection?: HTMLElement }>(root).selection : undefined;
	if (selection) selection.textContent = `#${prefix}: ${x},${y}`;
	this.drawFrame();
};

AutoTile.windowClose = function (this: typeof AutoTile, event: Event) {
	if (getAutoTileStore().changed) {
		event.preventDefault();
		const get = (key: string) => t('confirmation.' + key);
		Window.confirm!(
			{
				message: get('closeUnsavedTiles')
			},
			[
				{
					label: get('yes'),
					click: () => {
						getAutoTileStore().changed = false;
						Window.close!('autoTile');
					}
				},
				{
					label: get('no')
				}
			]
		);
	}
}.bind(AutoTile);

AutoTile.windowClosed = function (this: typeof AutoTile, _event: Event) {
	getAutoTileStore().templates = null;
	getAutoTileStore().template = null;
	this.nodes = null;
	this.node = null;
	this.frames = null;
	this.image = null;
	this.updateCanvas();
	this.templateList?.clear();
	// 节点 / 帧的清空走实例（元素上已无 `clear`）
	this.nodeList?.clear();
	this.frameList?.clear();
}.bind(AutoTile);

AutoTile.dprchange = function (this: typeof AutoTile, _event: Event) {
	if (this.nodes !== null) {
		this.updateCanvas();
		this.drawFrame();
	}
}.bind(AutoTile);

AutoTile.templatesKeydown = function (this: typeof AutoTile, event: KeyboardEvent) {
	const item = read(this);
	if (event.ctrlKey || event.metaKey) {
		switch (event.code) {
			case 'KeyC':
				AutoTile.copyTemplate!(item);
				break;
			case 'KeyV':
				AutoTile.pasteTemplate!();
				break;
		}
	} else if (event.altKey) {
		return;
	} else {
		switch (event.code) {
			case 'Insert':
				AutoTile.insertTemplate!(item);
				break;
			case 'Delete':
				AutoTile.deleteTemplate!(item);
				break;
		}
	}
};

AutoTile.templatesSelect = function (
	this: typeof AutoTile,
	payload: { value?: AutoTileTemplateData }
) {
	const item = payload.value;
	getAutoTileStore().template = item;
	this.nodes = item!.nodes;

	this.createNodeItems();
}.bind(AutoTile);

AutoTile.templatesChange = function (this: typeof AutoTile, _payload?: unknown) {
	getAutoTileStore().changed = true;
}.bind(AutoTile);

AutoTile.templatesPopup = function (
	this: typeof AutoTile,
	payload: { value?: AutoTileTemplateData | null; clientX: number; clientY: number }
) {
	const list = AutoTile.templateList!;
	const item = payload.value;
	const selected = !!item;
	const pastable = GlobalClipboard.has('yami.ruletile.template');
	const deletable = selected && getAutoTileStore().templates.length > 1;
	const get = (key: string) => t('menuAutoTileTemplateList.' + key);
	Menu.popup(
		{
			x: payload.clientX,
			y: payload.clientY
		},
		[
			{
				label: get('insert'),
				accelerator: 'Insert',
				click: () => {
					AutoTile.insertTemplate!(item ?? null);
				}
			},
			{
				label: get('copy'),
				accelerator: ctrl('C'),
				enabled: selected,
				click: () => {
					AutoTile.copyTemplate!(item ?? null);
				}
			},
			{
				label: get('paste'),
				accelerator: ctrl('V'),
				enabled: pastable,
				click: () => {
					AutoTile.pasteTemplate!(item ?? null);
				}
			},
			{
				label: get('delete'),
				accelerator: 'Delete',
				enabled: deletable,
				click: () => {
					AutoTile.deleteTemplate!(item!);
				}
			},
			{
				label: get('rename'),
				accelerator: 'F2',
				enabled: selected,
				click: () => {
					list.rename(item!);
				}
			},
			{
				type: 'separator'
			},
			{
				label: get('shift'),
				enabled: selected,
				click: () => {
					SceneShift.open!((x: number, y: number) => {
						AutoTile.shiftTemplateFrames!(item!, x, y);
					});
				}
			}
		]
	);
};

AutoTile.nodesWrite = function (this: typeof AutoTile, payload: { value?: number }) {
	const nodeIndex = payload.value;
	const node = this.nodes?.[nodeIndex as number];
	if (!node) return;
	getAutoTileStore().nodeIndex = nodeIndex;
	this.node = node;
	this.frames = node.frames;
	const rule = node.rule;
	const ruleBits = getAutoTileStore().ruleBits;
	for (let i = 0; i < 8; i++) {
		ruleBits[i] = (rule >> (i * 2)) & 0b11;
	}

	this.createFrameItems();
}.bind(AutoTile);

AutoTile.nodesPopup = function (
	this: typeof AutoTile,
	payload: { value?: number | null; clientX: number; clientY: number }
) {
	const id = payload.value;
	const cover = getAutoTileStore().template.cover;
	const nodes = this.nodes!;
	const selected = id !== null;
	const insertable = nodes.length < this.nodeMaximum!;
	const copyable = selected;
	const pastable = insertable && GlobalClipboard.has('yami.ruletile.node');
	const deletable = selected && nodes.length > 1;
	const coverable = selected && id !== cover;
	const get = (key: string) => t('menuAutoTileNodeList.' + key);
	Menu.popup(
		{
			x: payload.clientX,
			y: payload.clientY
		},
		[
			{
				label: get('insert'),
				accelerator: 'Insert',
				enabled: insertable,
				click: () => {
					this.insertNode(id ?? nodes.length);
				}
			},
			{
				label: get('cut'),
				accelerator: ctrl('X'),
				enabled: deletable,
				click: () => {
					this.cutNode(id ?? undefined);
				}
			},
			{
				label: get('copy'),
				accelerator: ctrl('C'),
				enabled: copyable,
				click: () => {
					this.copyNode(id ?? undefined);
				}
			},
			{
				label: get('paste'),
				accelerator: ctrl('V'),
				enabled: pastable,
				click: () => {
					this.pasteNode(id ?? nodes.length);
				}
			},
			{
				label: get('delete'),
				accelerator: 'Delete',
				enabled: deletable,
				click: () => {
					this.deleteNode(id ?? undefined);
				}
			},
			{
				label: get('setQuantity'),
				click: () => {
					SetQuantity.open!(
						nodes.length,
						this.nodeMaximum!,
						this.setNodeQuantity.bind(this)
					);
				}
			},
			{
				type: 'separator'
			},
			{
				label: get('setAsCover'),
				enabled: coverable,
				click: () => {
					getAutoTileStore().template.cover = id;
					getAutoTileStore().changed = true;
					this.createNodeItems();
				}
			}
		]
	);
}.bind(AutoTile);

AutoTile.nodesKeydown = function (this: typeof AutoTile, event: KeyboardEvent) {
	if (event.ctrlKey || event.metaKey) {
		switch (event.code) {
			case 'KeyX':
				AutoTile.cutNode!();
				break;
			case 'KeyC':
				AutoTile.copyNode!();
				break;
			case 'KeyV':
				AutoTile.pasteNode!();
				break;
		}
	} else if (event.altKey) {
		return;
	} else {
		switch (event.code) {
			case 'Insert':
				AutoTile.insertNode!();
				break;
			case 'Delete':
				AutoTile.deleteNode!();
				break;
		}
	}
};

AutoTile.ruleNeighborInput = function (this: typeof AutoTile) {
	const ruleBits = getAutoTileStore().ruleBits;
	let rule = 0;
	for (let i = 0; i < 8; i++) {
		rule |= ruleBits[i] << (i * 2);
	}
	AutoTile.node!.rule = rule;
	getAutoTileStore().changed = true;
};

AutoTile.framesWrite = function (this: typeof AutoTile, payload: { value?: number }) {
	getAutoTileStore().frameIndex = payload.value;
	this.drawFrame();
}.bind(AutoTile);

AutoTile.framesPopup = function (
	this: typeof AutoTile,
	payload: { value?: number | null; clientX: number; clientY: number }
) {
	const id = payload.value;
	const frames = this.frames!;
	const selected = id !== null;
	const editable = selected && this.image instanceof Image;
	const insertable = frames.length < this.frameMaximum!;
	const copyable = selected;
	const pastable = insertable && GlobalClipboard.has('yami.ruletile.frame');
	const deletable = selected && frames.length > 1;
	const get = (key: string) => t('menuAutoTileFrameList.' + key);
	Menu.popup(
		{
			x: payload.clientX,
			y: payload.clientY
		},
		[
			{
				label: get('edit'),
				accelerator: 'Enter',
				enabled: editable,
				click: () => {
					this.editFrame();
				}
			},
			{
				label: get('insert'),
				accelerator: 'Insert',
				enabled: insertable,
				click: () => {
					this.insertFrame(id ?? frames.length);
				}
			},
			{
				label: get('cut'),
				accelerator: ctrl('X'),
				enabled: deletable,
				click: () => {
					this.cutFrame(id ?? undefined);
				}
			},
			{
				label: get('copy'),
				accelerator: ctrl('C'),
				enabled: copyable,
				click: () => {
					this.copyFrame(id ?? undefined);
				}
			},
			{
				label: get('paste'),
				accelerator: ctrl('V'),
				enabled: pastable,
				click: () => {
					this.pasteFrame(id ?? frames.length);
				}
			},
			{
				label: get('delete'),
				accelerator: 'Delete',
				enabled: deletable,
				click: () => {
					this.deleteFrame(id ?? undefined);
				}
			},
			{
				label: get('setQuantity'),
				click: () => {
					SetQuantity.open!(
						frames.length,
						this.frameMaximum!,
						this.setFrameQuantity.bind(this)
					);
				}
			},
			{
				type: 'separator'
			},
			{
				label: get('generate'),
				enabled: editable && insertable,
				click: () => {
					FrameGenerator.open!((x: number, y: number, count: number) => {
						this.generateFrames(id!, x, y, count);
					});
				}
			}
		]
	);
}.bind(AutoTile);

AutoTile.framesKeydown = function (this: typeof AutoTile, event: KeyboardEvent) {
	if (event.ctrlKey || event.metaKey) {
		switch (event.code) {
			case 'KeyX':
				AutoTile.cutFrame!();
				break;
			case 'KeyC':
				AutoTile.copyFrame!();
				break;
			case 'KeyV':
				AutoTile.pasteFrame!();
				break;
		}
	} else if (event.altKey) {
		return;
	} else {
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter':
				event.stopPropagation();
				AutoTile.editFrame!();
				break;
			case 'Insert':
				AutoTile.insertFrame!();
				break;
			case 'Delete':
				AutoTile.deleteFrame!();
				break;
		}
	}
};

AutoTile.framesDoubleclick = function (this: typeof AutoTile, event: MouseEvent) {
	const element = event.target as HTMLElement;
	if (hasClass(element, 'common-item') && hasClass(element, 'selected')) {
		this.editFrame();
	}
}.bind(AutoTile);

AutoTile.canvasClick = function (this: typeof AutoTile) {
	this.editFrame();
}.bind(AutoTile);

AutoTile.imageInput = function (this: typeof AutoTile, _payload?: { value?: unknown }) {
	AutoTile.imageId = getAutoTileStore().imageId;
	AutoTile.image = null;
	AutoTile.drawFrame!();
};

AutoTile.offsetXInput = function (this: typeof AutoTile) {
	const x = getAutoTileStore().offsetX;
	if (AutoTile.offsetX !== x) {
		AutoTile.offsetX = x;
		AutoTile.drawFrame!();
	}
};

AutoTile.offsetYInput = function (this: typeof AutoTile) {
	const y = getAutoTileStore().offsetY;
	if (AutoTile.offsetY !== y) {
		AutoTile.offsetY = y;
		AutoTile.drawFrame!();
	}
};

AutoTile.confirm = function (this: typeof AutoTile) {
	if (getAutoTileStore().changed) {
		getAutoTileStore().changed = false;
		const templates = getAutoTileStore().templates;
		TreeList.deleteCaches(templates);
		Data.autotiles = templates;
		Data.createGUIDMap(templates);
		File.planToSave!(Data.manifest.project.autotiles);
	}
	const tiles = Palette.tileset!.tiles;
	const index = Palette.openIndex;
	const isNew = !tiles[index];
	tiles[index] = {
		template: getAutoTileStore().template.id,
		image: getAutoTileStore().imageId,
		x: getAutoTileStore().offsetX,
		y: getAutoTileStore().offsetY
	};
	if (isNew) {
		const { marquee } = Palette;
		if (marquee.visible) {
			const { x, y, width, height } = marquee;
			Palette.selectTiles(x, y, width, height);
		}
	}
	File.planToSave!(Palette.meta);
	Palette.requestRendering();
	Scene.requestRendering!();
	Window.close!('autoTile');
}.bind(AutoTile);

const autoTileBridgeKeys = [
	'templates',
	'template',
	'nodeIndex',
	'frameIndex',
	'offsetX',
	'offsetY',
	'imageId',
	'changed'
] as const;
import { getAutoTileStore } from '@app/stores/auto-tile';
import { computeIndexDigits, padZero } from '@app/utils/number';
import { clone as deepClone } from '@app/utils/object';

for (const key of autoTileBridgeKeys) {
	Object.defineProperty(AutoTile, key, {
		get: () => getAutoTileStore()[key],
		set: (value: unknown) => {
			Reflect.set(getAutoTileStore(), key, value);
		},
		configurable: true
	});
}
