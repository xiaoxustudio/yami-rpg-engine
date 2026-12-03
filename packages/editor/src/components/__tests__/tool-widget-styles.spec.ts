import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 控件自己的布局样式必须留在控件所在的组件里。
 *
 * 背景（2026-12-03 实报）：`#command-searcher` / `#command-suggestions` 的规则写进了
 * **懒加载**的 `Command.vue`；那两个控件（`CommandWidget` / `CommandSuggestions`）在启动时
 * 就挂载了，于是它们拿不到定位规则 —— 插入指令列表上方的搜索框掉到了「>」标记下面。
 * 组件 `<style>` 是全局的，但**只在组件被加载时注入**，寄生的样式随宿主窗口一起缺席。
 */
const TOOLS_DIR = join(__dirname, '..', 'tools');

const styleOf = (file: string): string =>
	/<style\b[^>]*>([\s\S]*?)<\/style>/.exec(readFileSync(join(TOOLS_DIR, file), 'utf8'))?.[1] ??
	'';

const ruleOf = (style: string, id: string): string =>
	new RegExp(`#${id}\\s*\\{[^}]*\\}`).exec(style)?.[0] ?? '';

describe('小挂件窗口的样式归属', () => {
	it('CommandWidget 自带 #command-searcher 的绝对定位', () => {
		const rule = ruleOf(styleOf('CommandWidget.vue'), 'command-searcher');
		expect(rule).toContain('position: absolute');
		expect(rule).toContain('top: 0');
		expect(ruleOf(styleOf('CommandWidget.vue'), 'command-searcher-mark')).toContain(
			'position: absolute'
		);
	});

	it('CommandSuggestions 自带 #command-suggestions 的固定定位', () => {
		const rule = ruleOf(styleOf('CommandSuggestions.vue'), 'command-suggestions');
		expect(rule).toContain('position: fixed');
	});

	it('懒加载的 Command.vue 不再声明这两个控件的规则（避免只在它打开后才生效）', () => {
		const style = styleOf('Command.vue');
		expect(style).not.toContain('#command-searcher');
		expect(style).not.toContain('#command-suggestions');
	});
});
