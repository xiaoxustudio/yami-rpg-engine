import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '@app/services/ai/markdown.ts';

describe('renderMarkdown', () => {
	it('渲染无序与有序列表', () => {
		expect(renderMarkdown('- 第一项\n- 第二项')).toContain('<ul>');
		expect(renderMarkdown('1. 第一步\n2. 第二步')).toContain('<ol>');
	});

	it('渲染行内代码与围栏代码块', () => {
		expect(renderMarkdown('执行 `showText` 指令')).toContain('<code>showText</code>');
		const block = renderMarkdown('```js\nconst a = 1;\n```');
		expect(block).toContain('<pre>');
		expect(block).toContain('language-js');
		expect(block).toContain('const a = 1;');
	});

	it('渲染表格', () => {
		const html = renderMarkdown('| 行 | 指令 |\n| --- | --- |\n| 1 | showText |');
		expect(html).toContain('<table>');
		expect(html).toContain('<th>行</th>');
		expect(html).toContain('<td>showText</td>');
	});

	it('行号引用渲染为可点击链接', () => {
		const html = renderMarkdown('详见 [[line:3]] 与 [[line:12]]');
		expect(html).toContain('data-line="3"');
		expect(html).toContain('data-line="12"');
		expect(html).toContain('class="event-ai-line"');
	});

	it('代码块内的行号引用保持原样', () => {
		const html = renderMarkdown('```\n[[line:3]]\n```');
		expect(html).not.toContain('data-line');
		expect(html).toContain('[[line:3]]');
	});

	it('原始 HTML 被转义', () => {
		const html = renderMarkdown('<script>alert(1)</script>');
		expect(html).not.toContain('<script>');
		expect(html).toContain('&lt;script&gt;');
	});

	it('图片只保留替代文本，不加载远程资源', () => {
		const html = renderMarkdown('![示意图](https://example.com/a.png)');
		expect(html).not.toContain('<img');
		expect(html).toContain('示意图');
	});
});
