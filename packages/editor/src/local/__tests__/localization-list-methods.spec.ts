import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import LocalizationWindow from '@app/components/tools/Localization.vue';
import { Localization } from '../local-window.ts';

vi.mock('@app/stores/local', () => ({
	useLocalStore: () => ({ syncState: vi.fn(), components: {} }),
	getLocalStore: () => ({ syncState: vi.fn(), components: {} })
}));

const patchNames = [
	'saveScroll',
	'restoreScroll',
	'cancelSearch',
	'createFolder',
	'createItem',
	'updateItemName'
] as const;

describe('语言包窗口：列表方法面补挂在句柄上', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		Localization.list = undefined as unknown as typeof Localization.list;
	});

	it('initialize 后句柄拿到 saveScroll/restoreScroll 等方法，元素上没有', async () => {
		const wrapper = mount(LocalizationWindow, { attachTo: document.body });
		await nextTick();

		Localization.initialize!();

		const list = Localization.list!;
		expect(list?.element).toBe(document.getElementById('localization-list'));
		for (const name of patchNames) {
			expect(typeof list[name], `句柄缺少 ${name}`).toBe('function');
			expect(
				(list.element as unknown as Record<string, unknown>)[name],
				`${name} 不该挂在元素上`
			).toBeUndefined();
		}
		expect(() => list.cancelSearch()).not.toThrow();
		expect(list.createFolder()).toMatchObject({ class: 'folder' });

		wrapper.unmount();
	});
});
