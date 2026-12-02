import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 显示出来的指令窗口必须自带 `#<id>` 的尺寸规则。
 *
 * 背景（2026-11-01 实报）：`Block.vue` 在迁移元素注册表时，把整个 `<style>` 块连带删掉，
 * 窗口从此没有宽高、子控件也没有定位——打开就是挤成一团的一小条，而当时全量测试是绿的
 * （jsdom 不应用 SFC 样式，尺寸问题测不出来）。这条用例改成读源码，守住"有窗口就得有尺寸"。
 *
 * `noWindow: true` 的指令（break / reset / pauseGame …）不显示窗口，模板里虽然没有样式块也合规。
 */
const COMMANDS_DIR = join(__dirname, '..', 'commands');

const WINDOW_TAG = /<(?:WindowFrame|YMWindowFrame)\b[\s\S]*?\bid="([A-Za-z0-9_-]+)"/;
const STYLE_BLOCK = /<style\b[^>]*>([\s\S]*?)<\/style>/;

const windows = readdirSync(COMMANDS_DIR)
	.filter((file) => file.endsWith('.vue'))
	.map((file) => ({
		file,
		source: readFileSync(join(COMMANDS_DIR, file), 'utf8')
	}))
	.filter(({ source }) => !source.includes('noWindow: true'));

describe('指令窗口尺寸：显示出来的窗口都带 #id 的宽高', () => {
	for (const { file, source } of windows) {
		const id = WINDOW_TAG.exec(source)?.[1];

		it(`${file} 的 #${id} 规则声明了 width / height`, () => {
			expect(id, '模板里找不到窗口 id').toBeTruthy();
			const style = STYLE_BLOCK.exec(source)?.[1] ?? '';
			const rule = new RegExp(`#${id}\\s*\\{[^}]*\\}`).exec(style)?.[0] ?? '';
			expect(rule, `#${id} 缺少样式规则（窗口会挤成一条）`).toContain('width');
			expect(rule, `#${id} 缺少样式规则（窗口会挤成一条）`).toContain('height');
		});
	}
});
