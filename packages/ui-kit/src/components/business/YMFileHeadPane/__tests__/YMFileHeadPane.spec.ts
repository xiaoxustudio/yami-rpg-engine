import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import YMFileHeadPane from '@ui-kit/components/business/YMFileHeadPane/YMFileHeadPane.vue';

type HeadApi = InstanceType<typeof YMFileHeadPane>;

interface FileItem {
	name: string;
	parent?: FileItem;
	subfolders: FileItem[];
}

const makeFolder = (name: string, parent?: FileItem): FileItem => ({
	name,
	parent,
	subfolders: []
});

/**
 * 句柄表桩：nav 只承诺 `getSelections()`（选中项不再是元素/内部变量属性），
 * body 提供 `content`（DOM 焦点落点）与 `getFileCount()`（搜索模式的条数）。
 */
const makeLinks = (
	options: { selections?: FileItem[]; display?: string; count?: number } = {}
) => ({
	browser: {
		display: options.display ?? 'normal',
		backToParentFolder: vi.fn(),
		searchFiles: vi.fn()
	},
	nav: {
		getSelections: () => options.selections ?? [],
		load: vi.fn(),
		scrollToSelection: vi.fn()
	},
	body: {
		content: document.createElement('div'),
		getFileCount: () => options.count ?? 0,
		setViewIndex: vi.fn()
	}
});

describe('YMFileHeadPane', () => {
	it('mounts with key dom structure', () => {
		const wrapper = mount(YMFileHeadPane, { props: { links: makeLinks() } });
		expect(wrapper.element.classList.contains('file-head-pane')).toBe(true);
		expect(wrapper.element.querySelector('.file-head-address')).toBeTruthy();
		expect(wrapper.element.querySelector('.upper-level-directory')).toBeTruthy();
		expect(wrapper.element.querySelector('.file-head-searcher')).toBeTruthy();
		expect(wrapper.element.querySelector('.file-head-view')).toBeTruthy();
	});

	it('updateAddress renders single folder breadcrumb', async () => {
		const folder = makeFolder('Root');
		const links = makeLinks({ selections: [folder] });
		const wrapper = mount(YMFileHeadPane, { props: { links } });
		(wrapper.vm as HeadApi).updateAddress();
		await wrapper.vm.$nextTick();
		const address = wrapper.element.querySelector('.file-head-address') as HTMLElement;
		const folderEl = address.querySelector('file-head-address-folder');
		expect(folderEl).toBeTruthy();
		expect(folderEl!.textContent).toBe('Root');
	});

	it('updateAddress renders search count', async () => {
		const links = makeLinks({ display: 'search', count: 5 });
		const wrapper = mount(YMFileHeadPane, { props: { links } });
		(wrapper.vm as HeadApi).updateAddress();
		await wrapper.vm.$nextTick();
		const address = wrapper.element.querySelector('.file-head-address') as HTMLElement;
		expect(address.textContent).toContain('5 个文件');
	});

	it('back button calls browser.backToParentFolder', async () => {
		const links = makeLinks();
		const wrapper = mount(YMFileHeadPane, { props: { links } });
		await wrapper.find('.upper-level-directory').trigger('click');
		expect(links.browser.backToParentFolder).toHaveBeenCalled();
	});

	it('点击中间层面包屑加载该层文件夹，而不是根目录', async () => {
		const a = makeFolder('a');
		const b = makeFolder('b', a);
		const c = makeFolder('c', b);
		a.subfolders = [b];
		b.subfolders = [c];
		const links = makeLinks({ selections: [c] });
		const wrapper = mount(YMFileHeadPane, {
			props: { links, isFolderItem: (obj: unknown) => obj === a || obj === b },
			attachTo: document.body
		});
		(wrapper.vm as HeadApi).updateAddress();
		await wrapper.vm.$nextTick();
		const address = wrapper.element as HTMLElement;
		const parts = Array.from(address.querySelectorAll<HTMLElement>('file-head-address-folder'));
		expect(parts.map((part) => part.textContent)).toEqual(['a', 'b', 'c']);
		parts[1].dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
		await wrapper.vm.$nextTick();
		parts[1].dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
		expect(links.nav.load).toHaveBeenCalledWith(b);
		wrapper.unmount();
	});
});

describe('YMFileHeadPane 的卸载清理', () => {
	/** 渲染出一个地址栏文件夹节点，并在它上面按下（这会登记 window 上的 pointerup） */
	const pressAddressFolder = async (wrapper: ReturnType<typeof mount>) => {
		(wrapper.vm as HeadApi).updateAddress();
		await wrapper.vm.$nextTick();
		const address = wrapper.element.querySelector('.file-head-address') as HTMLElement;
		const folderEl = address.querySelector('file-head-address-folder') as HTMLElement;
		expect(folderEl).toBeTruthy();
		folderEl.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
	};

	it('按下后卸载：登记在 window 上的 pointerup 被摘掉', async () => {
		const links = makeLinks({ selections: [makeFolder('Root')] });
		const wrapper = mount(YMFileHeadPane, { props: { links } });
		await pressAddressFolder(wrapper);

		const removed: string[] = [];
		const spy = vi
			.spyOn(window, 'removeEventListener')
			.mockImplementation((type: string | symbol) => void removed.push(String(type)));
		wrapper.unmount();
		spy.mockRestore();

		expect(removed).toContain('pointerup');
	});

	it('没按下过任何地址节点时，卸载不会误摘 pointerup', () => {
		const wrapper = mount(YMFileHeadPane, { props: { links: makeLinks() } });

		const removed: string[] = [];
		const spy = vi
			.spyOn(window, 'removeEventListener')
			.mockImplementation((type: string | symbol) => void removed.push(String(type)));
		wrapper.unmount();
		spy.mockRestore();

		expect(removed).not.toContain('pointerup');
	});

	it('地址栏文件夹：按下后抬起会导航到该文件夹（once 监听走 enabled 通道）', async () => {
		const root = makeFolder('Root');
		const sub = makeFolder('Sub', root);
		root.subfolders = [sub];
		const links = makeLinks({ selections: [root, sub] });
		const wrapper = mount(YMFileHeadPane, { props: { links }, attachTo: document.body });
		(wrapper.vm as HeadApi).updateAddress();
		await nextTick();

		const address = wrapper.element.querySelector('.file-head-address') as HTMLElement;
		const folders = address.querySelectorAll('file-head-address-folder');
		expect(folders.length).toBe(2);
		const first = folders[0] as HTMLElement;
		first.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
		await nextTick();
		first.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
		expect(links.nav.load).toHaveBeenCalledWith(root);
		wrapper.unmount();
	});
});
