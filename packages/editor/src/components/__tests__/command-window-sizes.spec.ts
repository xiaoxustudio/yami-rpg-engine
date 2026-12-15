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

const dimensionsOf = (style: string, id: string): { width?: string; height?: string } => {
	const body = new RegExp(`#${id}\\s*\\{([^}]*)\\}`).exec(style)?.[1] ?? '';
	const mixin = /@include\s+ym\.dialog-window\(\s*([^,]+?)\s*,\s*(.+?)\s*\);/.exec(body);
	if (mixin) {
		const height = mixin[2].trim();
		return { width: mixin[1].trim(), height: height === 'null' ? undefined : height };
	}
	return {
		width: /(?:^|[\s;])width\s*:\s*([^;]+);/.exec(body)?.[1]?.trim(),
		height: /(?:^|[\s;])height\s*:\s*([^;]+);/.exec(body)?.[1]?.trim()
	};
};

const windows = readdirSync(COMMANDS_DIR)
	.filter((file) => file.endsWith('.vue'))
	.map((file) => ({
		file,
		source: readFileSync(join(COMMANDS_DIR, file), 'utf8')
	}))
	.filter(({ source }) => !source.includes('noWindow: true'));

describe('指令窗口尺寸：显示出来的窗口都带 #id 的宽高', () => {
	for (const { file, source } of windows) {
		const id = WINDOW_TAG.exec(source)?.[1] ?? '';

		it(`${file} 的 #${id} 规则声明了 width / height`, () => {
			expect(id, '模板里找不到窗口 id').toBeTruthy();
			const style = STYLE_BLOCK.exec(source)?.[1] ?? '';
			const { width, height } = dimensionsOf(style, id);
			expect(width, `#${id} 缺少 width（窗口会挤成一条）`).toBeTruthy();
			expect(height, `#${id} 缺少 height（窗口会挤成一条）`).toBeTruthy();
		});
	}
});

/**
 * 4 个数字框横排（裁切 / 色调这类）的窗户必须够宽：
 * `2×10`(外边距) + `100`(标签列) + `4`(列间 gap) + `4×60`(数字框最小宽) + `3×4`(格内 gap) = 376。
 *
 * 低于这个宽度时，`.number-box` 的 60px 最小宽会把 `1fr` 列撑出去，整行被窗口边缘裁掉
 * （2026-12-02 实报：设置按钮 → 按钮属性 → 色调，第 4 个数字框只露出半个）。
 */
const TOOLS_DIR = join(__dirname, '..', 'tools');
const FOUR_COLUMN_MIN_WIDTH = 376;

const windowWidthOf = (source: string, id: string): number => {
	const style = STYLE_BLOCK.exec(source)?.[1] ?? '';
	const width = dimensionsOf(style, id).width ?? '';
	const match = /^(\d+)px$/.exec(width);
	return match ? Number(match[1]) : Number.NaN;
};

const toolSources = readdirSync(TOOLS_DIR)
	.filter((file) => file.endsWith('.vue'))
	.map((file) => ({ file, source: readFileSync(join(TOOLS_DIR, file), 'utf8') }));

const fourColumnWindows = toolSources.filter(
	({ source }) => source.includes('with-4-columns') && source.includes('<NumberBox')
);

describe('工具窗口尺寸：4 列数字框要放得下', () => {
	it('扫描口径仍有命中（否则这条门禁已失效）', () => {
		expect(fourColumnWindows.length).toBeGreaterThan(0);
	});

	for (const { file, source } of fourColumnWindows) {
		const id = WINDOW_TAG.exec(source)?.[1] ?? '';

		it(`${file} 的 #${id} 宽度容得下 4 列数字框`, () => {
			expect(id, '模板里找不到窗口 id').toBeTruthy();
			expect(
				windowWidthOf(source, id),
				`#${id} 宽度不足 ${FOUR_COLUMN_MIN_WIDTH}px，4 列数字框会被裁掉`
			).toBeGreaterThanOrEqual(FOUR_COLUMN_MIN_WIDTH);
		});
	}
});
