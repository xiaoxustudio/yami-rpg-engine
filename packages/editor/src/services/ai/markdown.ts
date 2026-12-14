import MarkdownIt from 'markdown-it';
import { getYamiI18n } from '@app/i18n';

interface LineRefToken {
	meta?: { line?: number };
}

interface InlineStateLike {
	src: string;
	pos: number;
	push(type: string, tag: string, nesting: number): LineRefToken;
}

const LINE_PREFIX = '[[line:';

const md = new MarkdownIt({
	html: false,
	linkify: false,
	breaks: true,
	typographer: false
});

md.inline.ruler.before('link', 'event-line-ref', (state: InlineStateLike, silent: boolean) => {
	const start = state.pos;
	if (!state.src.startsWith(LINE_PREFIX, start)) return false;
	const end = state.src.indexOf(']]', start + LINE_PREFIX.length);
	if (end === -1) return false;
	const raw = state.src.slice(start + LINE_PREFIX.length, end).trim();
	const line = Number(raw);
	if (!Number.isInteger(line) || line <= 0) return false;
	if (!silent) {
		const token = state.push('event_line_ref', '', 0);
		token.meta = { line };
	}
	state.pos = end + 2;
	return true;
});

md.renderer.rules.event_line_ref = (tokens: LineRefToken[], index: number): string => {
	const line = tokens[index]?.meta?.line ?? 0;
	const label = getYamiI18n().global.t('components.event-ai-line.content', { line });
	return `<a href="#" class="event-ai-line" data-line="${line}">${md.utils.escapeHtml(label)}</a>`;
};

md.renderer.rules.image = (tokens: Array<{ content?: string }>, index: number): string =>
	md.utils.escapeHtml(tokens[index]?.content ?? '');

export function renderMarkdown(text: string): string {
	return md.render(text ?? '');
}
