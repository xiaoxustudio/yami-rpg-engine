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

	type Bindable = Element | object;
	type BindTarget = Bindable | null | undefined;

	const listen = (
		target: BindTarget,
		type: 'focus' | 'blur',
		listener: (event: Event) => void
	): void => {
		if (target == null) return;
		const control = target as { on?: (type: string, listener: (event: Event) => void) => void };
		if (typeof control.on === 'function') {
			control.on(type, listener);
			return;
		}
		const el = target instanceof Element ? target : elementOf(target);
		el?.addEventListener(type, listener);
	};

	function bindInput(
		elements: BindTarget[] | NodeListOf<Element>,
		editor: InputEditor,
		owner: InputOwner,
		callback?: (data: Record<string, unknown>) => void
	) {
		const blur = inputBlur(editor, owner, callback);
		for (const target of elements as BindTarget[]) {
			listen(target, 'focus', inputFocus as (event: Event) => void);
			listen(target, 'blur', blur as (event: Event) => void);
		}
	}

	function bindSliders(sliders: BindTarget[] | NodeListOf<Element>) {
		if (!sliderFocus || !sliderBlur) {
			return;
		}
		for (const target of sliders as BindTarget[]) {
			listen(target, 'focus', sliderFocus as (event: Event) => void);
			listen(target, 'blur', sliderBlur as (event: Event) => void);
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
