import { scriptCommandNodes } from '@app/composables/command-nodes';
import { getWindowHandle } from '@app/composables/window-handles';
import { controlApiOfElement } from '@app/utils/control-instance';
import { Window } from '@app/tools/window-object.ts';
import { onToolWindowMounted } from '@app/tools/tool-window-host';
import { getFocus } from '@app/utils/element-utils';
import { Command } from '@app/commands/command-object.ts';

import { CommandSuggestion, CommandSuggestionItem } from './command-tip.ts';
import { Token } from '@app/commands/token.ts';
import { TreeList } from '@app/components/tree-list.ts';
import { Data } from '@app/data/data-object.ts';
import { getLazyWindow } from '@app/tools/window-registry';
import { PluginManager } from '@app/plugin/plugin.ts';
import { getYamiI18n } from '@app/i18n';
import type { YamiElement } from '@app/types/element-api';
import { compress } from '@app/utils/string';
import { clone as deepClone } from '@app/utils/object';
import { getLogStore } from '@app/stores/log';

const t = (key: string, named?: Record<string, unknown>) =>
	getYamiI18n().global.t(key, named ?? {});

const Layout = getLazyWindow('layout', () =>
	import('@app/tools/window-cluster').then((m) => m.Layout)
);

/** `initialize` 会因窗口懒挂载而重跑，localize 监听只能挂一次。 */
let customLocalizeBound = false;

interface CustomParameter {
	type: string;
	key: string;
	options?: unknown[];
	dataItems?: Array<{ name: string }>;
}

interface CustomFolder {
	class: 'folder';
	value: string;
	expanded?: boolean;
	children: CustomCommandItem[] | null;
}

interface CustomCommandItem {
	class: 'custom';
	value: string;
	name: string;
	desc?: string;
	keywords?: string;
	unspacedName?: string;
}

interface ScriptObject {
	id: string;
	parameters: Record<string, unknown> | null;
}

interface ParameterWrapBox extends HTMLElement {
	wrap: ParameterWrap;
	meta: unknown;
	data: unknown;
}

interface ParameterWrap {
	box: ParameterWrapBox;
	grid: YamiElement;
	children: unknown[];
}

interface ParameterPane {
	configure(options: {
		getData?: () => ScriptObject[];
		onResize?: () => void;
		createDetailBox?: () => ParameterWrap;
		clear?: () => void;
	}): void;
	metas: unknown[];
	wraps: ParameterWrap[];
	recycle(node: unknown): void;
	update(): void;
	clear(): void;
	scriptChange?: (event: Event) => void;
}

Command.custom = {
	customFolder: null as CustomFolder | null,
	commandNameMap: null as Record<string, string> | null,
	windowX: null as number | null,
	windowY: null as number | null,
	parsingScript: { id: '', parameters: null } as ScriptObject,
	loadedScript: { id: '', parameters: null } as ScriptObject,

	initialize: function (): void {
		if (!customLocalizeBound) {
			customLocalizeBound = true;
			window.addEventListener('localize', this.windowLocalize);
		}

		this.windowFrame = getWindowHandle('scriptCommand') ?? undefined;
		const paneEl = scriptCommandNodes
			.pickHandle('parameterPane')
			?.element() as YamiElement | null;
		this.parameterPaneEl = paneEl;
		this.parameterPane = (
			paneEl ? (controlApiOfElement(paneEl) as unknown as ParameterPane | null) : null
		) as typeof Command.custom.parameterPane;
		this.parameterGrid = scriptCommandNodes
			.pickHandle('parameterGrid')
			?.element() as YamiElement;

		if (!this.parameterPane) {
			// 脚本指令窗口是懒挂载的：initAll 时控件还不在注册表里，挂载后再接一次
			onToolWindowMounted('scriptCommand', () => Command.custom.initialize());
			return;
		}
		const scriptList: ScriptObject[] = [this.loadedScript];
		const grid = this.parameterGrid;

		const box = scriptCommandNodes
			.pickHandle('parameterDetail')
			?.element() as unknown as ParameterWrapBox;
		if (!box) return;
		const wrap: ParameterWrap = { box, grid, children: [] };
		box.wrap = wrap;
		this.parameterPane!.configure({
			getData: () => scriptList,
			onResize: () => {
				const height = grid.clientHeight;
				if (this.windowFrame!.root)
					this.windowFrame!.root.style.height = `${height + 78}px`;
				this.windowFrame!.absolute?.(this.windowX ?? 0, this.windowY ?? 0);
			},
			createDetailBox: () => wrap,
			clear: function (this: ParameterPane): void {
				this.metas = [];
				const { wraps } = this;
				if (wraps.length !== 0) {
					const { children, box: firstBox } = wraps[0];
					let i = children.length;
					while (--i >= 0) {
						this.recycle(children[i]);
					}
					firstBox.meta = null;
					firstBox.data = null;
					children.length = 0;
					wraps.length = 0;
				}
				window.removeEventListener('script-change', this.scriptChange as never);
			}
		});

		this.windowFrame?.root?.addEventListener('closed', (_event: Event) => {
			this.loadedScript.parameters = null;
			this.parameterPane?.clear?.();
		});
	},

	parse: function (id: string, parameters: Record<string, unknown>): Record<string, unknown>[] {
		const meta = Data.scripts[id];
		const name = this.commandNameMap?.[id];
		if (meta === undefined || name === undefined) {
			const label = t('command.invalidCommand');
			const cmdId = Command.parseUnlinkedId!(id);
			return [{ color: 'invalid' }, { text: `${label}: ${cmdId}` }];
		}
		const script = this.parsingScript;
		script.id = id;
		script.parameters = parameters;
		PluginManager.reconstruct(script);
		parameters = script.parameters!;
		script.parameters = null;
		const mParameters = meta.parameters as CustomParameter[];
		if (mParameters.length === 0) {
			return [{ color: 'custom' }, { text: name }];
		}
		const words = Command.words;
		const states = meta.manager.states;
		for (const parameter of mParameters) {
			const { type, key } = parameter;
			const value = parameters[key];
			if (states[key] === false) {
				continue;
			}
			switch (type) {
				case 'boolean':
					words.push(Command.setBooleanColor!(value));
					continue;
				case 'number':
					words.push(Command.setNumberColor!(value));
					continue;
				case 'variable-number':
					words.push(Command.parseVariableNumber!(value));
					continue;
				case 'string':
					words.push(Command.setStringColor!(`"${String(value)}"`));
					continue;
				case 'option': {
					const index = parameter.options!.indexOf(value);
					if (index !== -1) {
						const { name } = parameter.dataItems![index];
						words.push(meta.langMap.update().get(name));
					}
					continue;
				}
				case 'easing':
					words.push(
						(Data.easings.map as Record<string, { name: string }>)[value as string].name
					);
					continue;
				case 'team':
					words.push(
						(Data.teams.map as Record<string, { name: string }>)[value as string].name
					);
					continue;
				case 'variable':
					words.push(
						value
							? Command.parseVariable!({ type: 'global', key: value }, 'any')
							: Token('none')
					);
					continue;
				case 'attribute':
					words.push(Command.parseAttributeKey!('', value, 'object'));
					continue;
				case 'attribute-key':
					words.push(Command.parseAttributeKey!('', value, 'string'));
					continue;
				case 'attribute-group':
					words.push(Command.parseAttributeGroup!(value));
					continue;
				case 'enum':
				case 'enum-value':
					words.push(Command.parseEnumString!(value));
					continue;
				case 'enum-group':
					words.push(Command.parseEnumGroup!(value));
					continue;
				case 'file':
				case 'image':
				case 'audio':
					words.push(Command.parseFileName!(value));
					continue;
				case 'variable-getter':
				case 'variable-setter':
					words.push(Command.parseVariable!(value, 'any'));
					continue;
				case 'actor-getter':
					words.push(Command.parseActor!(value));
					continue;
				case 'skill-getter':
					words.push(Command.parseSkill!(value));
					continue;
				case 'state-getter':
					words.push(Command.parseState!(value));
					continue;
				case 'equipment-getter':
					words.push(Command.parseEquipment!(value));
					continue;
				case 'item-getter':
					words.push(Command.parseItem!(value));
					continue;
				case 'element-getter':
					words.push(Command.parseElement!(value));
					continue;
				case 'position-getter':
					words.push(Command.parsePosition!(value));
					continue;
				case 'number[]': {
					const numbers: (number | string)[] = (value as number[]).slice(0, 5);
					for (let i = 0; i < numbers.length; i++) {
						numbers[i] = Command.setNumberColor!(numbers[i] as number);
					}
					if ((value as number[]).length > 5) {
						numbers.push(Token('...'));
					}
					words.push(Token('[') + numbers.join(Token(', ')) + Token(']'));
					continue;
				}
				case 'string[]': {
					const strings: string[] = (value as string[]).slice(0, 5);
					for (let i = 0; i < strings.length; i++) {
						strings[i] = Command.setStringColor!(
							`"${Command.parseMultiLineString!(strings[i])}"`
						);
					}
					if ((value as string[]).length > 5) {
						strings.push(Token('...'));
					}
					words.push(Token('[') + strings.join(Token(', ')) + Token(']'));
					continue;
				}
				case 'keycode':
					words.push(value ? Command.setStringColor!(value) : Token('null'));
					continue;
				case 'color':
					words.push(Command.parseHexColor!(value));
					continue;
			}
		}
		return [{ color: 'custom' }, { text: name + Token(': ') }, { text: words.join() }];
	},

	load: function (id: string, parameters: Record<string, unknown>): void {
		this.loadedScript.id = id;
		this.loadedScript.parameters = deepClone(parameters);
		this.windowX = Window.absolutePos.x;
		this.windowY = Window.absolutePos.y;
		this.parameterPane!.update();
		const selector = Layout.focusableSelector;
		const focusable = this.parameterPaneEl?.querySelector(selector) ?? null;
		if (focusable) getFocus(focusable);
		this.windowFrame?.setTitle?.(this.commandNameMap?.[id] ?? id);
	},

	save: function (): void {
		Command.save!(Command.custom.loadedScript.parameters ?? {});
	},

	loadCommandList: loadCustomCommandList,

	windowLocalize: function (_event: Event): void {
		if (Command.custom.commandNameMap) {
			void loadCustomCommandList().catch((error: unknown) => {
				getLogStore().logThrow(error);
			});
		}
	}
};

export async function loadCustomCommandList(): Promise<void> {
	if (!Data.commands) return;
	const { list } = CommandSuggestion;
	if (!list) return;
	if (!Command.custom.customFolder) {
		if (list.data instanceof Promise) {
			list.data = await list.data;
		}
		(list.data as object[] as CommandSuggestionItem[]).push(
			(Command.custom.customFolder = {
				class: 'folder',
				value: 'custom',
				expanded: true,
				children: null
			})
		);
	}
	const commands: CustomCommandItem[] = [];
	const commandNameMap: Record<string, string> = {};
	for (const command of Data.commands) {
		const id = command.id;
		let meta = Data.scripts[id];
		if (meta instanceof Promise) {
			// oxlint-disable-next-line no-await-in-loop
			meta = await meta;
		}
		if (!meta || id in commandNameMap) {
			continue;
		}
		const map = meta.langMap.update();
		const name = command.alias || map.get(meta.overview.plugin) || Command.parseFileName!(id);
		commandNameMap[id] = name;
		commands.push({
			class: 'custom',
			value: id,
			name: name,
			desc: map.get(meta.overview.desc),
			keywords: command.keywords,
			unspacedName: compress(name)
		});
	}
	Command.custom.customFolder.children = commands;
	Command.custom.commandNameMap = commandNameMap;
	CommandSuggestion.windowLocalize!(new Event('localize'));
	TreeList.createParents(commands, Command.custom.customFolder);
}
