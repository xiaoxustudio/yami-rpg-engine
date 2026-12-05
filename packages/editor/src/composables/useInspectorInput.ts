import { Inspector } from '@app/inspector/inspector.ts';

import { elementOf } from '@app/utils/element-utils';
interface InputEditor {
	target: unknown;
}

export type InputOwner = object;

export function useInspectorInput() {
	const inputFocus = Inspector.inputFocus;

	const inputBlur = (
		editor: InputEditor,
		owner: InputOwner,
		callback?: (data: Record<string, unknown>) => void
	) => {
		if (!Inspector.inputBlur) {
			return () => {};
		}
		return Inspector.inputBlur(editor, owner, callback as never);
	};

	const sliderFocus = Inspector.sliderFocus;
	const sliderBlur = Inspector.sliderBlur;

	/** 控件实例也行：焦点监听绑到它的根元素上。 */
	type Bindable = Element | object;
	type BindTarget = Bindable | null | undefined;

	const toElement = (target: BindTarget): Element | null => {
		if (target == null) return null;
		if (target instanceof Element) return target;
		if (typeof (target as { element?: unknown }).element === 'function') {
			return (target as { element(): HTMLElement | null }).element();
		}
		return elementOf(target);
	};

	function bindInput(
		elements: BindTarget[] | NodeListOf<Element>,
		editor: InputEditor,
		owner: InputOwner,
		callback?: (data: Record<string, unknown>) => void
	) {
		const blur = inputBlur(editor, owner, callback);
		for (const target of elements as BindTarget[]) {
			const el = toElement(target);
			if (!el) continue;
			el.addEventListener('focus', inputFocus);
			el.addEventListener('blur', blur);
		}
	}

	function bindSliders(sliders: BindTarget[] | NodeListOf<Element>) {
		if (!sliderFocus || !sliderBlur) {
			return;
		}
		for (const target of sliders as BindTarget[]) {
			const el = toElement(target);
			if (!el) continue;
			el.addEventListener('focus', sliderFocus);
			el.addEventListener('blur', sliderBlur);
		}
	}

	return {
		inputFocus,
		inputBlur,
		sliderFocus,
		sliderBlur,
		bindInput,
		bindSliders
	};
}
