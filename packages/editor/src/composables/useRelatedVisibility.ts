import type { Ref } from 'vue';
import { hide, show } from '@app/utils/dom';

export function useRelatedVisibility(root: Ref<HTMLElement | null>) {
	return (visible: boolean): void => {
		const el = root.value;
		if (!el) return;
		let node: Node | null = el.previousSibling;
		while (node instanceof Text) node = node.previousSibling;
		if (node instanceof Element && node.classList.contains('text')) {
			if (visible) show(node as HTMLElement);
			else hide(node as HTMLElement);
		}
		if (visible) show(el);
		else hide(el);
	};
}
