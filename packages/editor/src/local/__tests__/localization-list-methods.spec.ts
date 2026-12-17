import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import LocalizationWindow from '@app/components/tools/Localization.vue';
import { getLocalizationStore } from '@app/stores/localization';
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

	it('检查器按语言渲染 textarea、回传输入并按内容测高', async () => {
		const store = getLocalizationStore();
		store.panelLanguages = ['zh-CN', 'en-US'];
		store.panelContents['zh-CN'] = '你好';
		store.panelContents['en-US'] = 'Hello';
		store.panelItem = {
			id: '1',
			name: 'Text',
			contents: { 'zh-CN': '你好', 'en-US': 'Hello' }
		};
		const wrapper = mount(LocalizationWindow, { attachTo: document.body });
		await nextTick();
		const inputs = wrapper.findAll('#localization-inspector textarea');
		expect(inputs).toHaveLength(2);
		expect((inputs[0].element as HTMLTextAreaElement).value).toBe('你好');
		const spy = vi.spyOn(Localization, 'panelInput').mockImplementation(() => {});
		await inputs[0].setValue('新内容');
		expect(spy).toHaveBeenCalledWith('zh-CN', '新内容');
		spy.mockRestore();
		Object.defineProperty(inputs[0].element, 'scrollHeight', {
			value: 100,
			configurable: true
		});
		store.panelContents['zh-CN'] = '新内容';
		await nextTick();
		await nextTick();
		const box = inputs[0].element.closest('.text-area') as HTMLElement;
		expect(box.style.height).toBe('111px');
		wrapper.unmount();
	});
});
