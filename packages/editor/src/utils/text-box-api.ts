import { getElementApi, type TextBoxApi } from '@yami/ui-kit';

/**
 * 搜索框等文本输入的元素 → api。
 *
 * 元素只作 DOM；addCloseButton / setPlaceholder / setMaxLength / deleteInputContent /
 * read / write 等方法都在 api 上（旁表），这里按元素反查。
 */
export function textBoxApiOf(el: unknown): TextBoxApi | null {
	if (!(el instanceof HTMLElement)) return null;
	return getElementApi<TextBoxApi>(el);
}
