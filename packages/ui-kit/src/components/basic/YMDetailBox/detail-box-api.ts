import { getElementApi, setElementApi } from '../../../utils/element-apis';
import { show, hide } from '../../../utils/dom';
import { createPayloadEvent } from '../../../utils/payload-event';
import type { ControlPair } from '../../../utils/control-pair';

export interface DetailBoxApi {
	toggle(): void;
	open(...args: unknown[]): void;
	close(...args: unknown[]): void;
	on(...args: unknown[]): void;
}

export function attachDetailBoxApi(el: HTMLElement): DetailBoxApi {
	const existing = getElementApi<DetailBoxApi>(el);
	if (existing) return existing;
	const box = el;
	let toggleEventEnabled = false;

	const isSummary = (node: Element): boolean =>
		node.classList.contains('detail-summary') ||
		node.tagName.toLowerCase() === 'detail-summary';

	const apply = (open: boolean): void => {
		for (const node of box.children) {
			if (!isSummary(node)) {
				if (open) {
					show(node as HTMLElement);
				} else {
					hide(node as HTMLElement);
				}
			}
		}
	};

	const emitToggle = (value: string): void => {
		if (!toggleEventEnabled) return;
		const toggle = createPayloadEvent('toggle', {} as { value: string });
		toggle.value = value;
		box.dispatchEvent(toggle);
	};

	const open = function (): void {
		if (!box.hasAttribute('open')) {
			box.setAttribute('open', '');
			apply(true);
			emitToggle('open');
		}
	};

	const close = function (): void {
		if (box.hasAttribute('open')) {
			box.removeAttribute('open');
			apply(false);
			emitToggle('closed');
		}
	};

	const toggle = function (): void {
		if (box.hasAttribute('open')) {
			close();
		} else {
			open();
		}
	};

	const on = function (
		type: string,
		listener: (event: Event) => void,
		listenerOptions?: boolean | AddEventListenerOptions
	): void {
		box.addEventListener(type, listener as EventListener, listenerOptions);
		if (type === 'toggle') {
			toggleEventEnabled = true;
		}
	};

	// 能力对象放旁表（元素只作 key）：元素上不再挂方法
	const api: DetailBoxApi = { open, close, toggle, on };
	setElementApi(box, api);

	if (box.hasAttribute('open')) {
		apply(true);
	} else {
		apply(false);
	}

	return api;
}

export function createDetailBoxElement(): ControlPair<DetailBoxApi> {
	const el = document.createElement('div');
	el.className = 'detail-box';
	el.setAttribute('open', '');
	return { root: el, api: attachDetailBoxApi(el) };
}
