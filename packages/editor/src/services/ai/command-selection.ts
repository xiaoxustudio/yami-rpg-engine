import { Command } from '@app/commands/command-object.ts';
import { Data } from '@app/data/data-object.ts';
import { getUIStore } from '@app/stores/ui';
import type { ProposalCommand } from './types.ts';

const UI_ELEMENT_CLASSES = [
	'button',
	'text',
	'image',
	'progressbar',
	'dialogbox',
	'textbox',
	'window',
	'video',
	'animation',
	'container',
	'reference'
] as const;

const SET_TEXT_KEYS = new Set([
	'content',
	'size',
	'lineSpacing',
	'letterSpacing',
	'color',
	'font',
	'effect',
	'blend'
]);

const SET_BUTTON_TEXT_KEYS = new Set(['content', 'size', 'letterSpacing']);

interface PresetLike {
	data?: { class?: unknown };
}

interface SelectorLike {
	type?: unknown;
	presetId?: unknown;
}

const baseIdOf = (id: string): string => (id.startsWith('!') ? id.slice(1) : id);

const presetClassOf = (presetId: unknown): string => {
	if (typeof presetId !== 'string' || presetId.length === 0) return '';
	const presets = Data.uiPresets as Record<string, PresetLike> | null | undefined;
	const preset = presets?.[presetId];
	const elementClass = preset?.data?.class;
	return typeof elementClass === 'string' ? elementClass : '';
};

export const elementClassOf = (element: unknown): string => {
	if (element === null || typeof element !== 'object') return '';
	const selector = element as SelectorLike;
	if (
		selector.type !== 'by-id' &&
		selector.type !== 'by-ancestor-and-id' &&
		selector.type !== 'by-ancestor'
	) {
		return '';
	}
	return presetClassOf(selector.presetId);
};

export const commandIdForElementClass = (elementClass: string): string => {
	if (!elementClass) return '';
	const expected = `set${elementClass}`.toLowerCase();
	return Object.keys(Command.cases).find((id) => id.toLowerCase() === expected) ?? '';
};

const propertyKeysOf = (command: ProposalCommand): string[] => {
	const properties = command.params.properties;
	if (!Array.isArray(properties)) return [];
	return (properties as Array<{ key?: unknown }>)
		.map((property) => (typeof property?.key === 'string' ? property.key : ''))
		.filter((key) => key.length > 0);
};

const withCommandId = (command: ProposalCommand, nextId: string): ProposalCommand => {
	const prefix = command.id.startsWith('!') ? '!' : '';
	return { ...command, id: `${prefix}${nextId}` };
};

export function correctCommandSelection(commands: ProposalCommand[]): ProposalCommand[] {
	return commands.map((command) => {
		const id = baseIdOf(command.id);
		const elementClass = elementClassOf(command.params.element);
		const properties = propertyKeysOf(command);
		if (!elementClass || properties.length === 0) {
			return command;
		}
		if (id === 'setText' && elementClass === 'button') {
			const target = commandIdForElementClass('button');
			const allowed = properties.every((key) => SET_BUTTON_TEXT_KEYS.has(key));
			if (target && allowed) return withCommandId(command, target);
		}
		if (id === 'setButton' && elementClass === 'text') {
			const target = commandIdForElementClass('text');
			const allowed = properties.every((key) => SET_TEXT_KEYS.has(key));
			if (target && allowed) return withCommandId(command, target);
		}
		return command;
	});
}

export function selectionErrorOf(command: ProposalCommand): string | null {
	const id = baseIdOf(command.id);
	const elementClass = elementClassOf(command.params.element);
	if (!elementClass) return null;
	if (id === 'setText' && elementClass === 'button') {
		return '目标元素是按钮，按钮文本等属性应使用 setButton，不要使用 setText';
	}
	if (id === 'setButton' && elementClass === 'text') {
		return '目标元素是文本元素，应使用 setText，不要使用 setButton';
	}
	return null;
}

export function formatElementCommandGuide(): string {
	const lines = [
		'## 元素类型与指令选择',
		'修改 UI 元素属性前先判断元素类型，使用该类型对应的 set 指令；不同类型之间不要混用。'
	];
	for (const elementClass of UI_ELEMENT_CLASSES) {
		const commandId = commandIdForElementClass(elementClass);
		if (!commandId) continue;
		const note =
			elementClass === 'button'
				? '按钮的文本内容、尺寸、图片等属性使用该指令，不要用 setText'
				: elementClass === 'text'
					? '文本元素的内容、颜色等属性使用 setText，不要用 setButton'
					: '该元素类型的属性优先使用该指令';
		lines.push(`- ${elementClass} 元素：${commandId}；${note}`);
	}
	lines.push('- 显示、隐藏、锁定等通用元素状态使用 setElement。');
	lines.push('- 引用当前选中的元素来源时使用 @当前检查器对象，让编辑器解析出具体元素。');
	lines.push(
		'- 用户直接粘贴 GUID 时，使用 {"element":{"type":"by-id","presetId":"该 GUID"}} 引用，并按解析出的元素类型选择对应的 set 指令。'
	);
	lines.push('## 读取元素属性');
	lines.push(
		'- 读取文本元素内容：先用 setString 写入临时变量，operand 使用 {"type":"element","element":{"type":"by-id","presetId":"..."},"property":"text-content"}。'
	);
	lines.push('- 文本框使用 property "textBox-text"，对话框使用 property "dialogBox-content"。');
	lines.push(
		'- 元素属性取值 {type:"element",key:"16 位 ID"} 中的 key 是项目自定义元素属性（如 target/state/index/shortcutKey），不是 content；不要向用户索要“内容属性 ID”。'
	);
	lines.push(
		'- 把读取到的文本写入按钮：setButton 的 properties 用 {"key":"content","value":"<local:临时变量>"}。'
	);
	return lines.join('\n');
}

export function currentElementClass(): string {
	try {
		const target = getUIStore().target as { class?: unknown } | null;
		return typeof target?.class === 'string' ? target.class : '';
	} catch {
		return '';
	}
}
