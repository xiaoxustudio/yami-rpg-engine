import type { ObjectDirective } from 'vue';

/**
 * `v-wheel`：显式以 `{ passive: false }` 注册 wheel 监听。
 *
 * 用途：这些处理器需要 `preventDefault()`（滚轮缩放 / 调数值），不能用 `.passive`；
 * 但模板 `@wheel` 会以「未声明 passive」的方式注册，Chromium 会打印
 * 「Added non-passive event listener to a scroll-blocking 'wheel' event」。
 * 显式声明 `passive: false` 表示这是**有意的**非 passive 监听，告警随之消失。
 */
interface WheelDirectiveState {
	handler: (event: WheelEvent) => void;
}

const states = new WeakMap<HTMLElement, WheelDirectiveState>();

const bind = (el: HTMLElement, handler: (event: WheelEvent) => void): void => {
	const state: WheelDirectiveState = { handler };
	states.set(el, state);
	el.addEventListener('wheel', (event) => state.handler(event), { passive: false });
};

export const vWheel: ObjectDirective<HTMLElement, ((event: WheelEvent) => void) | undefined> = {
	mounted(el, binding) {
		if (binding.value) bind(el, binding.value);
	},
	updated(el, binding) {
		const state = states.get(el);
		if (!state) {
			if (binding.value) bind(el, binding.value);
			return;
		}
		if (binding.value) state.handler = binding.value;
	}
};
