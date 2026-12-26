import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import PlayAnimation from '@app/components/commands/PlayAnimation.vue';
import { Animation } from '@app/animation/animation-window.ts';
import { Window } from '@app/tools/window-object.ts';
import { elementDataOf } from '@open-yami/ui-kit';
import { controlApi } from '@app/__tests__/control-api';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn() }),
	getLocalStore: () => ({ syncState: vi.fn() })
}));

const motionValues = (): string[] =>
	(
		elementDataOf<{ dataItems?: Array<{ value: string }> }>(
			document.getElementById('playAnimation-motion')!
		).dataItems ?? []
	).map((item) => item.value);

const NONE = { name: '无', value: '' };
const IDLE = [
	{ name: 'Idle', value: 'idle' },
	{ name: 'Walk', value: 'walk' }
];

describe('playAnimation 动作候选：跟着动画刷新，且从不空列表', () => {
	let wrapper: ReturnType<typeof mount> | null = null;

	beforeEach(() => {
		setActivePinia(createPinia());
		Window.open = vi.fn();
		Window.close = vi.fn();
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = null;
	});

	const mountWindow = async () => {
		wrapper = mount(PlayAnimation, { attachTo: document.body });
		await wrapper.vm.$nextTick();
	};

	it('没选动画时也有一条「无」（下拉打开不能是空白）', async () => {
		const getMotionListItems = vi.fn((id: string) => (id === '' ? [NONE] : IDLE));
		Animation.getMotionListItems = getMotionListItems as never;

		await mountWindow();

		expect(motionValues()).toEqual(['']);
		expect(getMotionListItems).toHaveBeenCalledWith('');
	});

	it('动画框限定为动画文件：filter=animation 落到元素上（选择器读 el.filter）', async () => {
		await mountWindow();

		const box = document.getElementById('playAnimation-animationId') as HTMLElement & {
			filter?: string;
		};
		expect(box.filter).toBe('animation');
	});

	it('选动画换成该动画的动作；清空动画回到「无」而不是留着上一条动画的动作', async () => {
		Animation.getMotionListItems = vi.fn((id: string) => (id === '' ? [NONE] : IDLE)) as never;

		await mountWindow();
		const animationBox = controlApi('playAnimation-animationId') as unknown as {
			input(value: unknown): void;
		};

		animationBox.input('anim-1');
		await wrapper!.vm.$nextTick();
		expect(motionValues()).toEqual(['idle', 'walk']);

		animationBox.input('');
		await wrapper!.vm.$nextTick();
		expect(motionValues()).toEqual(['']);
	});
});
