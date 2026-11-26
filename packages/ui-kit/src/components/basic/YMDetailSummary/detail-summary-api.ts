import { getElementApi, setElementApi } from '../../../utils/element-apis';
import type { ControlPair } from '../../../utils/control-pair';

export interface DetailSummaryApi {
	toggle(): void;
	on(...args: unknown[]): void;
}

export function attachDetailSummaryApi(el: HTMLElement): DetailSummaryApi {
	const existing = getElementApi<DetailSummaryApi>(el);
	if (existing) return existing;
	const summary = el;

	const findBox = (node: Element): (HTMLElement & { toggle?: () => void }) | null => {
		let parent = node.parentElement;
		while (parent) {
			if (
				parent.classList.contains('detail-box') ||
				parent.tagName.toLowerCase() === 'detail-box'
			) {
				return parent;
			}
			parent = parent.parentElement;
		}
		return null;
	};

	const toggle = (): void => {
		const parent =
			(summary.closest('.detail-box') as (HTMLElement & { toggle?: () => void }) | null) ??
			findBox(summary);
		// 详情框的能力也在旁表里（元素只作 key）
		getElementApi<{ toggle?(): void }>(parent)?.toggle?.();
	};

	const keydown = (event: KeyboardEvent): void => {
		switch (event.code) {
			case 'Enter':
			case 'NumpadEnter':
				if (
					!(event as KeyboardEvent & { cmdOrCtrlKey?: boolean }).cmdOrCtrlKey &&
					!event.altKey
				) {
					toggle();
				}
				break;
		}
	};

	const pointerdown = (event: PointerEvent): void => {
		if (event.button === 0 && event.target === summary) {
			toggle();
		}
	};

	// 能力对象放旁表（元素只作 key）：元素上不再挂方法
	const api: DetailSummaryApi = {
		toggle,
		on: (
			type: string,
			listener: (event: Event) => void,
			listenerOptions?: boolean | AddEventListenerOptions
		): void => {
			summary.addEventListener(type, listener as EventListener, listenerOptions);
		}
	};

	setElementApi(summary, api);

	summary.addEventListener('keydown', keydown);
	summary.addEventListener('pointerdown', pointerdown);

	return api;
}

export function createDetailSummaryElement(): ControlPair<DetailSummaryApi> {
	const el = document.createElement('div');
	el.className = 'detail-summary';
	return { root: el, api: attachDetailSummaryApi(el) };
}
