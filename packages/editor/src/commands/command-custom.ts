import { nextTick } from 'vue';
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
import { getYamiI18n } from '@app/i18n';
import type { YamiElement } from '@app/types/element-api';
import { compress } from '@app/utils/string';
import { clone as deepClone } from '@app/utils/object';
import { getLogStore } from '@app/stores/log';
import { activeRuntimeCommandGroups, activeRuntimeCommands } from '@app/plugins/runtime-bridge';
import { lookupRuntimeMeta, reconstructRuntimeScript } from '@app/plugins/runtime-meta';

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

interface CustomGroupFolder extends CustomFolder {
	name: string;
	desc?: string;
	children: CustomCommandItem[];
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

interface ParameterPane {
	configure(options: {
		getData?: () => ScriptObject[];
		onResize?: () => void;
		detailTarget?: () => HTMLElement | null;
	}): void;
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
		const grid = this.parameterGrid as unknown as HTMLElement | null;
		this.parameterPane!.configure({
			getData: () => scriptList,
			onResize: () => {
				const height = grid?.clientHeight ?? 0;
				this.windowFrame!.setHeight?.(height + 78);
				this.windowFrame!.absolute?.(this.windowX ?? 0, this.windowY ?? 0);
			},
			detailTarget: () => grid
		});

		this.windowFrame?.on?.('closed', (_event: Event) => {
			this.loadedScript.parameters = null;
			this.parameterPane?.clear?.();
		});
	},

	parse: function (id: string, parameters: Record<string, unknown>): Record<string, unknown>[] {
		const meta = lookupRuntimeMeta(id);
		const name = this.commandNameMap?.[id];
		if (meta === undefined || name === undefined) {
			const label = t('command.invalidCommand');
			const cmdId = Command.parseUnlinkedId!(id);
			return [{ color: 'invalid' }, { text: `${label}: ${cmdId}` }];
		}
		const script = this.parsingScript;
		script.id = id;
		script.parameters = parameters;
		reconstructRuntimeScript(script);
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
				case 'param-list':
				case 'repeatable-group': {
					const rows = Array.isArray(value) ? value : [];
					words.push(Token(`{ ${rows.length} rows}`));
					continue;
				}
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
		void nextTick(() => {
			const selector = Layout.focusableSelector;
			const focusable = this.parameterPaneEl?.querySelector(selector) ?? null;
			if (focusable) getFocus(focusable);
		});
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
	if (!CommandSuggestion.list) return;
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
	const groups = new Map(activeRuntimeCommandGroups().map((group) => [group.id, group]));
	const groupFolders = new Map<string, CustomGroupFolder>();
	const orderedGroups: CustomGroupFolder[] = [];
	const ungrouped: CustomCommandItem[] = [];
	const commandNameMap: Record<string, string> = {};
	const projectCommands = Array.isArray(Data.commands) ? Data.commands : [];
	for (const command of activeRuntimeCommands()) {
		const id = command.id;
		const meta = lookupRuntimeMeta(id);
		if (!meta || id in commandNameMap) {
			continue;
		}
		const projectItem = projectCommands.find((entry) => entry.id === id);
		if (projectItem && projectItem.enabled === false) {
			continue;
		}
		const map = meta.langMap.update();
		const alias = projectItem?.alias || command.alias;
		const keywords = projectItem?.keywords || command.keywords;
		const name = alias || map.get(meta.overview.plugin) || Command.parseFileName!(id);
		commandNameMap[id] = name;
		const item = {
			class: 'custom',
			value: id,
			name,
			desc: map.get(meta.overview.desc),
			keywords,
			unspacedName: compress(name)
		} as CustomCommandItem;
		const group = command.groupId ? groups.get(command.groupId) : undefined;
		if (group) {
			let folder = groupFolders.get(group.id);
			if (!folder) {
				folder = {
					class: 'folder',
					value: `group:${group.id}`,
					name: group.title ?? group.id,
					desc: group.description,
					expanded: true,
					children: []
				};
				groupFolders.set(group.id, folder);
				orderedGroups.push(folder);
			}
			folder.children!.push(item);
		} else {
			ungrouped.push(item);
		}
	}
	Command.custom.customFolder.children =
		ungrouped.length > 0 || orderedGroups.length === 0 ? ungrouped : [];
	Command.custom.commandNameMap = commandNameMap;
	if (orderedGroups.length > 0) {
		const root = list.data as unknown as CommandSuggestionItem[];
		for (let index = root.length - 1; index >= 0; index--) {
			const item = root[index];
			if (item.class === 'folder' && item.value.startsWith('group:')) root.splice(index, 1);
		}
		const customIndex = root.indexOf(
			Command.custom.customFolder as unknown as CommandSuggestionItem
		);
		if (customIndex >= 0)
			root.splice(customIndex, 0, ...(orderedGroups as unknown as CommandSuggestionItem[]));
		else root.push(...(orderedGroups as unknown as CommandSuggestionItem[]));
	}
	CommandSuggestion.windowLocalize!(new Event('localize'));
	if (Command.custom.customFolder.children) {
		TreeList.createParents(
			Command.custom.customFolder.children as object[],
			Command.custom.customFolder as object
		);
	}
	for (const folder of orderedGroups) {
		if (folder.children) TreeList.createParents(folder.children as object[], folder as object);
	}
}

let commandRegistryBound = false;

export async function bindCustomCommandRegistry(): Promise<void> {
	const { ensureEditorPluginHost } = await import('@app/plugins/editor-plugin-host');
	const host = await ensureEditorPluginHost();
	if (!commandRegistryBound) {
		commandRegistryBound = true;
		host.registry.subscribe(() => {
			void loadCustomCommandList().catch((error: unknown) => {
				getLogStore().logThrow(error);
			});
		});
	}
	await loadCustomCommandList();
}
