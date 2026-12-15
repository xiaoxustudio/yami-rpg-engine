import { getElementApi, type TextBoxApi } from '@yami/ui-kit';
import { controlApiOfElement } from './control-instance';

/**
 * 搜索框等文本输入的元素 → api。
 *
 * 元素只作 DOM；addCloseButton / setPlaceholder / setMaxLength / deleteInputContent /
 * read / write 等方法都在 api 上（旁表），这里按元素反查。
 */
export function textBoxApiOf(el: unknown): TextBoxApi | null {
	if (el instanceof HTMLElement) {
		return getElementApi<TextBoxApi>(el) ?? (controlApiOfElement(el) as TextBoxApi | null);
	}
	if (el && typeof (el as Partial<TextBoxApi>).addCloseButton === 'function') {
		return el as TextBoxApi;
	}
	return null;
}
