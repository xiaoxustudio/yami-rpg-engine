import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMCommandList from '@ui-kit/components/business/YMCommandList/YMCommandList.vue';
import type {
	CommandListApiOptions,
	CommandRowText
} from '@ui-kit/components/business/YMCommandList/command-api';

interface ListElement extends HTMLElement {
	write(data: unknown): void;
	read(): unknown;
	readRows(): CommandRowText[];
	select(start: number, end?: number): void;
	getSelectionRows(): { start: number; end: number } | null;
	getSelectedCommand(): { line: number; id: string; params: Record<string, unknown> } | null;
	insertCommandsAt(anchor: number, commands: unknown[], position?: 'before' | 'after'): number[];
	on(type: string, listener: (event: Event) => void): void;
	history: unknown;
}

const makeCommand = (
	id: string,
	params: Record<string, unknown> = {},
	commands?: unknown[]
): Record<string, unknown> => (commands === undefined ? { id, params } : { id, params, commands });

class RecordingHistory {
	saves: Array<Record<string, unknown>> = [];
	constructor(public list: unknown) {}
	save(data: Record<string, unknown>): void {
		this.saves.push(data);
	}
	restore(): void {}
	canUndo(): boolean {
		return false;
	}
	canRedo(): boolean {
		return false;
	}
}

const makeOptions = (): CommandListApiOptions => ({
	command: {
		parse: (item: Record<string, unknown>) => {
			const contents: Record<string, unknown>[] = [
				{ color: 'normal' },
				{ text: String(item.id) }
			];
			if (Array.isArray(item.commands)) {
				contents.push({ children: item.commands });
			}
			return contents as never;
		},
		fetchVariables: () => [],
		insert: vi.fn(),
		edit: vi.fn(),
		parseUnlinkedId: (id: string) => id,
		colorizeCodeLines: vi.fn()
	},
	clipboard: {
		write: vi.fn(),
		read: () => [],
		has: () => false
	},
	commandHistory: RecordingHistory as unknown as CommandListApiOptions['commandHistory'],
	localize: {
		language: 'zh-CN',
		get: (key: string) => key,
		createGetter: () => (key: string) => key
	}
});

const mountList = async (): Promise<ListElement> => {
	const wrapper = mount(YMCommandList, { props: { options: makeOptions() } });
	const el = wrapper.element as unknown as ListElement & { clientHeight: number };
	Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
	Object.defineProperty(el, 'scrollTop', { value: 0, configurable: true, writable: true });
	el.scroll = (): void => {};
	await nextTick();
	return el;
};

const idsOf = (commands: unknown[]): string[] =>
	commands.map((command) => String((command as { id: string }).id));

describe('YMCommandList.readRows', () => {
	it('按可见行返回文本、行号与缩进（含末尾空行）', async () => {
		const el = await mountList();
		el.write([makeCommand('a'), makeCommand('b')]);
		await nextTick();

		const rows = el.readRows();
		expect(rows.map((row) => row.index)).toEqual([0, 1, 2]);
		expect(rows.map((row) => row.text)).toEqual(['a', 'b', '']);
		expect(rows.map((row) => row.indent)).toEqual([0, 0, 0]);
		expect(rows.map((row) => row.folded)).toEqual([false, false, false]);
	});

	it('子指令行带缩进，且行号与渲染顺序一致', async () => {
		const el = await mountList();
		el.write([
			makeCommand('a'),
			makeCommand('if', {}, [makeCommand('c1'), makeCommand('c2')]),
			makeCommand('b')
		]);
		await nextTick();

		const rows = el.readRows();
		expect(rows.map((row) => row.index)).toEqual(rows.map((_, index) => index));
		expect(rows.slice(0, 4).map((row) => row.text)).toEqual(['a', 'if', 'c1', 'c2']);
		expect(rows.map((row) => row.indent).slice(0, 4)).toEqual([0, 0, 1, 1]);
		expect(rows[rows.length - 1].text).toBe('');
		expect(rows.find((row) => row.text === 'b')?.indent).toBe(0);
	});

	it('折叠块只占一行并标记 folded', async () => {
		const el = await mountList();
		const data = [makeCommand('a'), makeCommand('if', {}, [makeCommand('c1')])];
		(data[1] as { folded?: boolean }).folded = true;
		el.write(data);
		await nextTick();

		const rows = el.readRows();
		expect(rows.map((row) => row.text)).toEqual(['a', 'if', '']);
		expect(rows[1].folded).toBe(true);
		expect(rows.filter((row) => row.folded)).toHaveLength(1);
	});

	it('读取不消耗渲染状态：之后重新绑定的行仍能显示文本', async () => {
		const el = await mountList();
		el.write([makeCommand('a'), makeCommand('b')]);
		await nextTick();

		el.readRows();
		const node = document.createElement('div');
		(
			el as unknown as { bindRowElement: (node: HTMLElement, index: number) => void }
		).bindRowElement(node, 1);

		expect(node.textContent).toContain('b');
	});
});

describe('YMCommandList.选择信息', () => {
	it('未选择时返回 null', async () => {
		const el = await mountList();
		el.write([makeCommand('a')]);
		await nextTick();

		expect(el.getSelectionRows?.()).toBeNull();
		expect(el.getSelectedCommand?.()).toBeNull();
	});

	it('返回选中行范围与选中指令', async () => {
		const el = await mountList();
		el.write([makeCommand('a'), makeCommand('b', { value: 2 })]);
		await nextTick();
		el.select?.(1);
		await nextTick();

		expect(el.getSelectionRows?.()).toEqual({ start: 1, end: 1 });
		expect(el.getSelectedCommand?.()).toMatchObject({
			line: 2,
			id: 'b',
			params: { value: 2 }
		});
	});
});

describe('YMCommandList.script 行渲染', () => {
	it('多行脚本的每一行都写入绑定后的 DOM', async () => {
		const options = makeOptions();
		options.command!.parse = () => [{ script: '// asd\nconst b = 2;' }];
		const wrapper = mount(YMCommandList, { props: { options } });
		const el = wrapper.element as unknown as ListElement & { clientHeight: number };
		Object.defineProperty(el, 'clientHeight', { value: 400, configurable: true });
		Object.defineProperty(el, 'innerHeight', { value: 400, configurable: true });
		await nextTick();
		el.write([makeCommand('script')]);
		await nextTick();
		await nextTick();

		const items = [...el.querySelectorAll('.command-item')];
		const texts = items.map((item) => item.textContent);
		expect(texts.join('|')).toContain('// asd');
		expect(texts.join('|')).toContain('const b = 2;');
		const colorize = vi.mocked(options.command!.colorizeCodeLines);
		expect(colorize).toHaveBeenCalled();
		const coloredLines = colorize.mock.calls.map((call) => call[1]);
		expect(coloredLines).toContain('// asd');
		expect(coloredLines).toContain('const b = 2;');
		expect(
			colorize.mock.calls.every((call) => call[0][0].classList.contains('command-text'))
		).toBe(true);
	});
});

describe('YMCommandList.insertCommandsAt', () => {
	it('在锚点行之后插入同级指令并写入历史', async () => {
		const el = await mountList();
		const data = [makeCommand('a'), makeCommand('b'), makeCommand('c')] as Record<
			string,
			unknown
		>[];
		el.write(data);
		await nextTick();

		const changed = vi.fn();
		el.on('change', changed);
		el.insertCommandsAt(0, [makeCommand('x')], 'after');

		expect(idsOf(data)).toEqual(['a', 'x', 'b', 'c']);
		expect(data[1]).not.toBe(data[0]);
		expect(changed).toHaveBeenCalled();
		const history = (data as { history?: RecordingHistory }).history;
		expect(history?.saves[0]).toMatchObject({ type: 'insert', index: 1 });
	});

	it('在子指令行之后插入落在同一子列表中', async () => {
		const el = await mountList();
		const data = [
			makeCommand('a'),
			makeCommand('if', {}, [makeCommand('c1'), makeCommand('c2')]),
			makeCommand('b')
		];
		el.write(data);
		await nextTick();

		el.insertCommandsAt(2, [makeCommand('x')], 'after');

		const children = (data[1] as { commands: Record<string, unknown>[] }).commands;
		expect(idsOf(children)).toEqual(['c1', 'x', 'c2']);
	});

	it('在末尾空行之前插入等价于追加到列表尾部', async () => {
		const el = await mountList();
		const data = [makeCommand('a'), makeCommand('b')];
		el.write(data);
		await nextTick();

		const rows = el.readRows();
		el.insertCommandsAt(rows.length - 1, [makeCommand('end')], 'before');

		expect(idsOf(data)).toEqual(['a', 'b', 'end']);
	});

	it('插入的是副本：外部对象后续被修改不影响已插入内容', async () => {
		const el = await mountList();
		const data = [makeCommand('a')];
		el.write(data);
		await nextTick();

		const proposal = makeCommand('proposal', { value: 1 });
		el.insertCommandsAt(0, [proposal], 'after');
		(proposal.params as { value: number }).value = 2;

		expect((data[1] as { params: { value: number } }).params.value).toBe(1);
	});
});
