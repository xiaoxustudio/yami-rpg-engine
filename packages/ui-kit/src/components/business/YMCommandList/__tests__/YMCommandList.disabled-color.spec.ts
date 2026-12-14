import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = (): string => readFileSync(join(__dirname, '..', 'YMCommandList.vue'), 'utf8');

const style = (): string => /<style\b[^>]*>([\s\S]*?)<\/style>/.exec(source())?.[1] ?? '';

const ruleOf = (marker: string): string => {
	const css = style();
	const index = css.indexOf(marker);
	if (index === -1) return '';
	const start = css.lastIndexOf('\n\n', index);
	const end = css.indexOf('}', index);
	return css.slice(start === -1 ? 0 : start, end + 1);
};

describe('被注释（!前缀）的指令行始终是灰色的禁用态', () => {
	it('未选中时所有文字颜色都压成禁用灰（必须 !important，否则会被 token 颜色规则盖掉）', () => {
		const rule = ruleOf(
			'.command-item.disabled:not(.selected) > .command-text:not(.transparent)'
		);
		expect(rule).not.toBe('');
		expect(rule).toContain('var(--command-color-mark-minor)');
		expect(rule).toContain('!important');
		expect(rule).toContain('.command-mark-major');
		expect(rule).toContain('.command-mark-minor');
		expect(rule).toContain('.command-fold');
		expect(rule).toContain('> .text)');
	});

	it('选中时沿用蓝色选中底上的半透明灰（保持禁用观感）', () => {
		const rule = ruleOf('.command-item.disabled.selected > .command-text:not(.transparent)');
		expect(rule).not.toBe('');
		expect(rule).toContain('var(--text-color-accelerator-selected)');
		expect(rule).toContain('!important');
	});
});
